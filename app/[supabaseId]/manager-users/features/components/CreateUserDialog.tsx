"use client"

import { useEffect, useRef, useState } from "react"
import { focusFirstInvalidField, PersonFields } from "@/components/teams/PersonFields"
import type { DirectoryTeam, TeamDirectory } from "@/lib/teams/team-directory"
import { validatePersonData, type PersonData, type PersonDataErrors } from "@/lib/teams/team-registration"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { emptyAccess } from "../utils/directoryUsers"
import { DialogPrimaryButton, DialogSecondaryButton, DirectoryDialog } from "./DirectoryDialog"
import { DirectoryNote, SeatNote } from "./DirectoryNote"
import { SingleTeamAccess } from "./TeamAccessFields"

const HTTP_CONFLICT = 409

type CreateUserDialogProps = { directory: TeamDirectory; teams: DirectoryTeam[]; onClose: () => void }

export function CreateUserDialog({ directory, teams, onClose }: CreateUserDialogProps) {
  const { createUser, isSaving } = useTeamDirectory()
  const { isMaster } = directory.viewer
  const [person, setPerson] = useState<PersonData>({ name: "", phone: "", email: "" })
  const [access, setAccess] = useState(() => emptyAccess(teams.length === 1 ? teams[0].id : ""))
  const [errors, setErrors] = useState<PersonDataErrors>({})
  const [teamError, setTeamError] = useState<string>()
  const [serverError, setServerError] = useState<string | null>(null)
  const formRef = useRef<HTMLDivElement>(null)

  // Durante o envio os campos ficam travados e não recebem foco.
  useEffect(() => {
    if (!isSaving) focusFirstInvalidField(formRef.current, errors)
  }, [errors, isSaving])

  const submit = async () => {
    const found = validatePersonData(person)
    const missingTeam = access.teamId ? undefined : "Selecione o time."
    setErrors(found)
    setTeamError(missingTeam)
    setServerError(null)
    if (Object.keys(found).length > 0 || missingTeam) return

    const response = await createUser(person, access)
    if (response?.ok) return onClose()
    if (response?.status === HTTP_CONFLICT) setErrors({ email: response.message })
    else if (response) setServerError(response.message)
  }

  return (
    <DirectoryDialog
      title="Preencher manualmente"
      description="Informe os dados e defina o acesso da pessoa."
      onClose={onClose}
      isBusy={isSaving}
      footer={
        <>
          <DialogSecondaryButton onClick={onClose} disabled={isSaving}>
            Cancelar
          </DialogSecondaryButton>
          <DialogPrimaryButton onClick={submit} disabled={isSaving}>
            {isSaving ? "Criando…" : isMaster && directory.seats.free === 0 ? "Ir para o pagamento" : "Criar usuário"}
          </DialogPrimaryButton>
        </>
      }
    >
      <div ref={formRef}>
        <PersonFields value={person} errors={errors} onChange={setPerson} disabled={isSaving} />
      </div>
      <SingleTeamAccess
        value={access}
        teams={teams}
        isMaster={isMaster}
        error={teamError}
        onChange={(next) => {
          setAccess(next)
          if (next.teamId) setTeamError(undefined)
        }}
      />
      <SeatNote seats={directory.seats} isMaster={isMaster} />
      {serverError && (
        <div role="alert">
          <DirectoryNote tone="warning">{serverError}</DirectoryNote>
        </div>
      )}
    </DirectoryDialog>
  )
}
