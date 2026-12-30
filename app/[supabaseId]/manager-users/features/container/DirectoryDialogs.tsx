"use client"

import type { DirectoryPayment, DirectoryRequest, DirectoryTeam, DirectoryUser, TeamDirectory } from "@/lib/teams/team-directory"
import { ApproveRequestDialog } from "../components/ApproveRequestDialog"
import { CreateUserDialog } from "../components/CreateUserDialog"
import { ConfirmDialog } from "../components/DirectoryDialog"
import { EditUserDialog } from "../components/EditUserDialog"
import { InviteLinkDialog } from "../components/InviteLinkDialog"
import { TeamFormDialog } from "../components/TeamFormDialog"
import { useTeamDirectory } from "../context/TeamDirectoryContext"

export type OpenDialog =
  | { kind: "create-user" }
  | { kind: "edit-user"; user: DirectoryUser }
  | { kind: "invite" }
  | { kind: "approve"; request: DirectoryRequest }
  | { kind: "team"; team?: DirectoryTeam }
  | { kind: "cancel-payment"; payment: DirectoryPayment }

function CancelPaymentDialog({ payment, onClose }: { payment: DirectoryPayment; onClose: () => void }) {
  const { cancelPayment, isSaving } = useTeamDirectory()
  return (
    <ConfirmDialog
      title={`Cancelar ${payment.name}?`}
      confirmLabel="Cancelar pendência"
      isBusy={isSaving}
      onCancel={onClose}
      onConfirm={async () => {
        if (await cancelPayment(payment.id)) onClose()
      }}
    >
      {payment.kind === "user"
        ? "O usuário não será criado e a cobrança sai da lista. Para incluir a pessoa depois, será preciso cadastrar de novo."
        : "O time não será criado e a cobrança sai da lista."}
    </ConfirmDialog>
  )
}

type DirectoryDialogsProps = { dialog: OpenDialog | null; directory: TeamDirectory; onClose: () => void }

export function DirectoryDialogs({ dialog, directory, onClose }: DirectoryDialogsProps) {
  const managedTeams = directory.teams.filter((team) => team.canManageUsers)
  switch (dialog?.kind) {
    case "create-user":
      return <CreateUserDialog directory={directory} teams={managedTeams} onClose={onClose} />
    case "edit-user":
      return (
        <EditUserDialog user={dialog.user} teams={managedTeams} isMaster={directory.viewer.isMaster} onClose={onClose} />
      )
    case "invite":
      return <InviteLinkDialog links={directory.links} teams={managedTeams} onClose={onClose} />
    case "approve":
      return (
        <ApproveRequestDialog request={dialog.request} directory={directory} teams={managedTeams} onClose={onClose} />
      )
    case "team":
      return <TeamFormDialog team={dialog.team} directory={directory} onClose={onClose} />
    case "cancel-payment":
      return <CancelPaymentDialog payment={dialog.payment} onClose={onClose} />
    default:
      return null
  }
}
