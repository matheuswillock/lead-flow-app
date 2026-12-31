"use client"

import { useState } from "react"
import { DEFAULT_TEAM_COLOR, DEFAULT_TEAM_ICON } from "@/lib/teams/team-appearance"
import type { TeamDirectory } from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import type { TeamAppearanceInput } from "../services/ITeamDirectoryService"
import { DialogPrimaryButton, DialogSecondaryButton, DirectoryDialog } from "./DirectoryDialog"
import { TeamPriceNote } from "./DirectoryNote"
import { isValidTeamName, TeamAppearanceFields } from "./TeamAppearanceFields"

const NEW_TEAM: TeamAppearanceInput = { name: "", color: DEFAULT_TEAM_COLOR, icon: DEFAULT_TEAM_ICON }

export function CreateTeamDialog({ directory, onClose }: { directory: TeamDirectory; onClose: () => void }) {
  const { createTeam, isSaving } = useTeamDirectory()
  const [appearance, setAppearance] = useState(NEW_TEAM)
  const { seats, viewer } = directory
  const goesToCheckout = viewer.isMaster && !seats.hasFreeTeam
  const create = async () => {
    if (await createTeam({ ...appearance, name: appearance.name.trim() })) onClose()
  }
  return (
    <DirectoryDialog
      title="Criar time"
      onClose={onClose}
      isBusy={isSaving}
      footer={
        <>
          <DialogSecondaryButton onClick={onClose} disabled={isSaving}>
            Cancelar
          </DialogSecondaryButton>
          <DialogPrimaryButton onClick={create} disabled={isSaving || !isValidTeamName(appearance.name)}>
            {isSaving ? "Criando…" : goesToCheckout ? "Ir para o pagamento" : "Criar time"}
          </DialogPrimaryButton>
        </>
      }
    >
      <TeamAppearanceFields value={appearance} onChange={setAppearance} />
      <p className="text-sm text-muted-foreground">Você adiciona as pessoas depois que o time for criado.</p>
      <TeamPriceNote seats={seats} isMaster={viewer.isMaster} />
    </DirectoryDialog>
  )
}
