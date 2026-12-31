"use client"

import { useId, useState } from "react"
import { Button } from "@/components/reui/button"
import { Checkbox } from "@/components/reui/checkbox"
import { Field, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import { TEAM_DELETION_LEADS_NOTICE } from "@/lib/leads/lead-deletion-copy"
import { useTeamActions, type TeamResource } from "../../context/useTeamSettings"
import type { TeamMembersDetail, TeamPerson } from "../../services/ITeamSettingsService"
import type { TeamCard } from "../../utils/teamCards"
import { DialogPrimaryButton, DialogSecondaryButton, DirectoryDialog } from "../DirectoryDialog"
import { ResourceState, SettingsSection } from "./SettingsSection"

type AdvancedSectionProps = {
  card: TeamCard
  detail: TeamResource<TeamMembersDetail>
  canTransfer: boolean
  canDelete: boolean
  /** O time deixou de ser desta pessoa ou de existir. */
  onTeamGone: () => Promise<void>
}

export function AdvancedSection({ card, detail, canTransfer, canDelete, onTeamGone }: AdvancedSectionProps) {
  const [dialog, setDialog] = useState<{ kind: "delete" } | { kind: "transfer"; person: TeamPerson } | null>(null)
  if (canTransfer && !detail.data) return <ResourceState resource={detail} label="Carregando opções do time" />
  return (
    <div className="flex flex-col gap-8">
      {canTransfer && (
        <TransferTeam
          candidates={detail.data?.transferCandidates ?? []}
          onTransfer={(person) => setDialog({ kind: "transfer", person })}
        />
      )}
      <SettingsSection
        title="Excluir time"
        description={
          canDelete
            ? "Remove o time e os agendamentos dele. Você pode exportar os dados antes."
            : "Este é o seu único time e está em uso, por isso não pode ser excluído."
        }
        action={
          canDelete && (
            <Button
              type="button"
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => setDialog({ kind: "delete" })}
            >
              Excluir time
            </Button>
          )
        }
      >
        {null}
      </SettingsSection>
      {dialog?.kind === "delete" && (
        <DeleteTeamDialog card={card} onClose={() => setDialog(null)} onTeamGone={onTeamGone} />
      )}
      {dialog?.kind === "transfer" && (
        <TransferTeamDialog card={card} person={dialog.person} onClose={() => setDialog(null)} onTeamGone={onTeamGone} />
      )}
    </div>
  )
}

function TransferTeam({ candidates, onTransfer }: { candidates: TeamPerson[]; onTransfer: (person: TeamPerson) => void }) {
  const id = useId()
  const [personId, setPersonId] = useState("")
  const person = candidates.find((candidate) => candidate.id === personId)
  return (
    <SettingsSection
      title="Transferir para outro master"
      description="O novo master assume a cobrança e a gestão deste time."
    >
      {candidates.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field className="gap-2">
            <FieldLabel htmlFor={id}>Novo master</FieldLabel>
            <Select value={personId} onValueChange={setPersonId}>
              <SelectTrigger id={id}>
                <SelectValue placeholder="Selecione a pessoa" />
              </SelectTrigger>
              <SelectContent>
                {candidates.map((candidate) => (
                  <SelectItem key={candidate.id} value={candidate.id} className="max-lg:min-h-11">
                    {candidate.name} ({candidate.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Button type="button" variant="outline" disabled={!person} onClick={() => person && onTransfer(person)}>
            Transferir time
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Ninguém deste time pode assumir a gestão.</p>
      )}
    </SettingsSection>
  )
}

type PasswordDialogProps = {
  title: string
  confirmLabel: string
  isBusy: boolean
  onClose: () => void
  onConfirm: (password: string) => Promise<void>
  children: React.ReactNode
}

function PasswordDialog({ title, confirmLabel, isBusy, onClose, onConfirm, children }: PasswordDialogProps) {
  const id = useId()
  const [password, setPassword] = useState("")
  return (
    <DirectoryDialog
      title={title}
      onClose={onClose}
      isBusy={isBusy}
      footer={
        <>
          <DialogSecondaryButton onClick={onClose} disabled={isBusy}>
            Voltar
          </DialogSecondaryButton>
          <DialogPrimaryButton
            variant="destructive"
            disabled={isBusy || !password}
            onClick={() => void onConfirm(password)}
          >
            {isBusy ? "Confirmando…" : confirmLabel}
          </DialogPrimaryButton>
        </>
      }
    >
      {children}
      <Field className="gap-2">
        <FieldLabel htmlFor={id}>Digite sua senha</FieldLabel>
        <Input
          id={id}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>
    </DirectoryDialog>
  )
}

type TeamGoneDialogProps = { card: TeamCard; onClose: () => void; onTeamGone: () => Promise<void> }

function TransferTeamDialog({ card, person, onClose, onTeamGone }: TeamGoneDialogProps & { person: TeamPerson }) {
  const { isBusy, run } = useTeamActions(card.id)
  const transfer = async (password: string) => {
    const response = await run(
      (service, session) => service.transferTeam(session, { newMasterId: person.id, password }),
      "Time transferido com sucesso."
    )
    if (response?.ok) await onTeamGone()
  }
  return (
    <PasswordDialog
      title={`Transferir ${card.name}?`}
      confirmLabel="Transferir time"
      isBusy={isBusy}
      onClose={onClose}
      onConfirm={transfer}
    >
      <p className="text-sm">
        <strong className="font-semibold">{person.name}</strong> assume a cobrança e a gestão deste time.
      </p>
    </PasswordDialog>
  )
}

function DeleteTeamDialog({ card, onClose, onTeamGone }: TeamGoneDialogProps) {
  const { isBusy, run } = useTeamActions(card.id)
  const [exportData, setExportData] = useState(false)
  const remove = async (password: string) => {
    const response = await run(
      (service, session) => service.deleteTeam(session, { password, exportData }),
      exportData
        ? "Exportação iniciada. O time será excluído quando o arquivo ficar pronto e você receberá um e-mail e uma notificação com o link."
        : "Time excluído."
    )
    if (response?.ok) await onTeamGone()
  }
  return (
    <PasswordDialog
      title={`Excluir ${card.name}?`}
      confirmLabel={exportData ? "Exportar e excluir" : "Excluir time"}
      isBusy={isBusy}
      onClose={onClose}
      onConfirm={remove}
    >
      <div className="flex flex-col gap-2 text-sm">
        <p className="font-medium">Você perderá:</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Agendamentos vinculados ao time</li>
          <li>O acesso de quem não estiver em outro time</li>
        </ul>
        <p>{TEAM_DELETION_LEADS_NOTICE}</p>
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
          <Checkbox checked={exportData} disabled={isBusy} onCheckedChange={(checked) => setExportData(checked === true)} />
          Exportar as informações do time antes de excluir
        </label>
        <p className="text-muted-foreground">
          {exportData
            ? "Geramos um ZIP com planilhas (leads, carteira, contratos, atividades, tarefas, agenda, formulários e e-mails) e só então excluímos o time. Você recebe o link por e-mail e por notificação, válido por 7 dias e só com seu login. Se a exportação falhar, o time não é excluído."
            : "Sem exportar, o time é excluído na hora e não há como recuperar nada."}
        </p>
        {exportData && (
          <p className="text-muted-foreground">
            O arquivo traz dados pessoais de leads e membros. Você é o responsável por guardá-lo e usá-lo conforme a LGPD.
          </p>
        )}
      </div>
    </PasswordDialog>
  )
}
