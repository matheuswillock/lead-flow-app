"use client"

import { useState } from "react"
import { maskPhone } from "@/lib/masks"
import type { DirectoryRequest, DirectoryTeam, TeamDirectory } from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { formatElapsed } from "../utils/directoryFormat"
import { emptyAccess } from "../utils/directoryUsers"
import {
  ConfirmDialog,
  DialogDangerButton,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DirectoryDialog,
} from "./DirectoryDialog"
import { SeatNote } from "./DirectoryNote"
import { SingleTeamAccess } from "./TeamAccessFields"

type ApproveRequestDialogProps = {
  request: DirectoryRequest
  directory: TeamDirectory
  teams: DirectoryTeam[]
  onClose: () => void
}

export function ApproveRequestDialog({ request, directory, teams, onClose }: ApproveRequestDialogProps) {
  const { approveRequest, isSaving, rejectRequest } = useTeamDirectory()
  const { isMaster } = directory.viewer
  const [access, setAccess] = useState(() => emptyAccess(request.teamId))
  const [isRejecting, setIsRejecting] = useState(false)

  if (isRejecting) {
    return (
      <ConfirmDialog
        title={`Recusar ${request.name}?`}
        confirmLabel="Recusar pedido"
        isBusy={isSaving}
        onCancel={() => setIsRejecting(false)}
        onConfirm={async () => {
          if (await rejectRequest(request.id)) onClose()
        }}
      >
        O pedido sai da lista e a pessoa não recebe acesso. Ela pode se cadastrar de novo enquanto o link estiver ativo.
      </ConfirmDialog>
    )
  }
  const personData = [
    { label: "Nome", value: request.name },
    { label: "Telefone", value: maskPhone(request.phone) },
    { label: "E-mail", value: request.email },
  ]
  return (
    <DirectoryDialog
      title="Aprovar cadastro"
      description={`Recebido pelo link · ${formatElapsed(request.createdAt, new Date())}`}
      onClose={onClose}
      isBusy={isSaving}
      footer={
        <>
          <DialogDangerButton onClick={() => setIsRejecting(true)} disabled={isSaving}>
            Recusar
          </DialogDangerButton>
          <DialogSecondaryButton onClick={onClose} disabled={isSaving}>
            Cancelar
          </DialogSecondaryButton>
          <DialogPrimaryButton
            disabled={isSaving || !access.teamId}
            onClick={async () => {
              if (await approveRequest(request, access)) onClose()
            }}
          >
            {isSaving ? "Aprovando…" : "Aprovar"}
          </DialogPrimaryButton>
        </>
      }
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {personData.map(({ label, value }) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 font-medium [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      <SingleTeamAccess value={access} teams={teams} isMaster={isMaster} onChange={setAccess} />
      <SeatNote seats={directory.seats} isMaster={isMaster} />
    </DirectoryDialog>
  )
}
