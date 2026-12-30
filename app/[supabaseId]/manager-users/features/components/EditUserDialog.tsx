"use client"

import { useEffect, useRef, useState } from "react"
import { Check } from "lucide-react"
import { focusFirstInvalidField, PersonFields } from "@/components/teams/PersonFields"
import type { DirectoryTeam, DirectoryUser } from "@/lib/teams/team-directory"
import { validatePersonData, type PersonData, type PersonDataErrors } from "@/lib/teams/team-registration"
import { maskPhone } from "@/lib/masks"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { plural } from "../utils/directoryFormat"
import { describeUserChanges } from "../utils/directoryUsers"
import { AccessEmailSection } from "./AccessEmailSection"
import {
  ConfirmDialog,
  DialogDangerButton,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DirectoryDialog,
} from "./DirectoryDialog"
import { MultiTeamAccess } from "./TeamAccessFields"

const HTTP_CONFLICT = 409

type EditUserDialogProps = {
  user: DirectoryUser
  /** Times cujos usuários este gestor administra. */
  teams: DirectoryTeam[]
  isMaster: boolean
  onClose: () => void
}

function ChangesReview(props: { name: string; changes: string[]; isSaving: boolean; error: string | null; onBack: () => void; onSave: () => void }) {
  const { name, changes, isSaving, error, onBack, onSave } = props
  return (
    <DirectoryDialog
      title="Confirmar alterações"
      description={name}
      onClose={onBack}
      isBusy={isSaving}
      footer={
        <>
          <DialogSecondaryButton onClick={onBack} disabled={isSaving}>
            Voltar
          </DialogSecondaryButton>
          <DialogPrimaryButton onClick={onSave} disabled={isSaving || changes.length === 0}>
            {isSaving ? "Salvando…" : "Salvar alterações"}
          </DialogPrimaryButton>
        </>
      }
    >
      {changes.length > 0 ? (
        <ul className="flex flex-col gap-3 text-sm">
          {changes.map((change) => (
            <li key={change} className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 break-words">{change}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">Nada foi alterado.</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </DirectoryDialog>
  )
}

export function EditUserDialog({ user, teams, isMaster, onClose }: EditUserDialogProps) {
  const { isSaving, removeUser, updateUser } = useTeamDirectory()
  const isManaged = (teamId: string) => teams.some((team) => team.id === teamId)
  const initial = {
    person: { name: user.name, phone: maskPhone(user.phone ?? ""), email: user.email },
    memberships: user.memberships.filter((membership) => isManaged(membership.teamId)),
  }
  const otherTeamsCount = user.hiddenTeamsCount + user.memberships.length - initial.memberships.length
  const [person, setPerson] = useState<PersonData>(initial.person)
  const [memberships, setMemberships] = useState(initial.memberships)
  const [errors, setErrors] = useState<PersonDataErrors>({})
  const [teamError, setTeamError] = useState<string>()
  const [serverError, setServerError] = useState<string | null>(null)
  const [step, setStep] = useState<"form" | "review" | "remove">("form")
  const formRef = useRef<HTMLDivElement>(null)

  // O foco no campo recusado espera o formulário voltar da revisão e os campos destravarem.
  useEffect(() => {
    if (step === "form" && !isSaving) focusFirstInvalidField(formRef.current, errors)
  }, [errors, isSaving, step])

  const chosen = memberships.filter((membership) => membership.teamId)
  const changes = describeUserChanges({ before: initial, after: { person, memberships: chosen }, teams })

  const review = () => {
    const isPersonTouched = JSON.stringify(person) !== JSON.stringify(initial.person)
    // Cadastro antigo sem telefone não pode impedir de mudar só o time.
    const found = isPersonTouched ? validatePersonData(person) : {}
    const missingTeam = chosen.length === 0 && otherTeamsCount === 0
    setErrors(found)
    setTeamError(missingTeam ? "Escolha pelo menos um time. Para tirar o acesso, use Remover." : undefined)
    setServerError(null)
    if (Object.keys(found).length === 0 && !missingTeam) setStep("review")
  }

  const save = async () => {
    const isPersonTouched = JSON.stringify(person) !== JSON.stringify(initial.person)
    const response = await updateUser(user.id, {
      ...(user.canEditPerson && isPersonTouched ? { person } : {}),
      memberships: chosen,
    })
    if (response?.ok) return onClose()
    if (response?.status === HTTP_CONFLICT) {
      setErrors({ email: response.message })
      setStep("form")
    } else if (response) setServerError(response.message)
  }

  if (step === "remove") {
    return (
      <ConfirmDialog
        title={`Remover ${user.name}?`}
        confirmLabel="Remover usuário"
        isBusy={isSaving}
        onCancel={() => setStep("form")}
        onConfirm={async () => {
          if (await removeUser(user)) onClose()
        }}
      >
        {otherTeamsCount > 0
          ? "A pessoa sai dos times que você gerencia e continua nos outros. Os leads dela continuam na conta e podem ser repassados."
          : "A pessoa perde o acesso na hora. Os leads dela continuam na conta e podem ser repassados."}
      </ConfirmDialog>
    )
  }
  if (step === "review") {
    return (
      <ChangesReview
        name={user.name}
        changes={changes}
        isSaving={isSaving}
        error={serverError}
        onBack={() => setStep("form")}
        onSave={save}
      />
    )
  }
  return (
    <DirectoryDialog
      title="Editar usuário"
      onClose={onClose}
      isBusy={isSaving}
      footer={
        <>
          <DialogDangerButton onClick={() => setStep("remove")} disabled={isSaving}>
            Remover
          </DialogDangerButton>
          <DialogSecondaryButton onClick={onClose} disabled={isSaving}>
            Cancelar
          </DialogSecondaryButton>
          <DialogPrimaryButton onClick={review} disabled={isSaving}>
            Revisar e salvar
          </DialogPrimaryButton>
        </>
      }
    >
      <div ref={formRef} className="flex flex-col gap-3">
        <PersonFields value={person} errors={errors} onChange={setPerson} disabled={isSaving || !user.canEditPerson} />
        {!user.canEditPerson && (
          <p className="text-sm text-muted-foreground">
            O cadastro desta pessoa é de outra conta. Aqui você altera só o acesso aos times.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-3">
        <MultiTeamAccess
          value={memberships}
          teams={teams}
          isMaster={isMaster}
          error={teamError}
          onChange={(next) => {
            setMemberships(next)
            setTeamError(undefined)
          }}
        />
        {otherTeamsCount > 0 && (
          <p className="text-sm text-muted-foreground">
            Também participa de {plural(otherTeamsCount, "outro time", "outros times")} que você não gerencia.
          </p>
        )}
      </div>
      <AccessEmailSection user={user} />
    </DirectoryDialog>
  )
}
