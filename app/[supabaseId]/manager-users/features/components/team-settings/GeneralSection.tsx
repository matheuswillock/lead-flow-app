"use client"

import { Checkbox } from "@/components/reui/checkbox"
import { useTeamContext } from "@/app/context/TeamContext"
import { useTeamActions, type TeamResource } from "../../context/useTeamSettings"
import type { TeamAppearanceInput } from "../../services/ITeamDirectoryService"
import type { TeamMembersDetail } from "../../services/ITeamSettingsService"
import type { TeamCard } from "../../utils/teamCards"
import { SwitchRow } from "../SwitchRow"
import { TeamAppearanceFields, TeamNameField } from "../TeamAppearanceFields"
import { SettingsSection } from "./SettingsSection"

type GeneralSectionProps = {
  card: TeamCard
  detail: TeamResource<TeamMembersDetail>
  appearance: TeamAppearanceInput
  onAppearanceChange: (appearance: TeamAppearanceInput) => void
}

export function GeneralSection({ card, detail, appearance, onAppearanceChange }: GeneralSectionProps) {
  return (
    <div className="flex flex-col gap-6">
      {card.team ? (
        <TeamAppearanceFields value={appearance} onChange={onAppearanceChange} />
      ) : (
        <TeamNameField value={appearance.name} onChange={(name) => onAppearanceChange({ ...appearance, name })} />
      )}
      {card.membership && <DefaultTeamSwitch card={card} />}
      {detail.data?.canManageTransferRoutes && <TransferTargets card={card} detail={detail} />}
    </div>
  )
}

function DefaultTeamSwitch({ card }: { card: TeamCard }) {
  const { refreshTeams } = useTeamContext()
  const { isBusy, run } = useTeamActions(card.id)
  const isDefault = card.membership?.isDefault === true
  const makeDefault = async () => {
    const response = await run((service, session) => service.patchTeam(session, { isDefault: true }), "Time padrão atualizado.")
    if (response?.ok) await refreshTeams()
  }
  return (
    <SwitchRow
      label="Time padrão"
      description={
        isDefault
          ? "Já é o time padrão. Para trocar, marque outro time como padrão."
          : "Este time será selecionado automaticamente ao entrar na conta."
      }
      checked={isDefault}
      disabled={isDefault || isBusy || card.membership?.isAssociateAccount === true}
      onToggle={() => void makeDefault()}
    />
  )
}

function TransferTargets({ card, detail }: { card: TeamCard; detail: TeamResource<TeamMembersDetail> }) {
  const { teams } = useTeamContext()
  const { isBusy, run } = useTeamActions(card.id)
  const options = teams.filter((team) => team.id !== card.id && !team.isPending)
  const selected = (detail.data?.transferTargets ?? []).map((target) => target.teamId)
  const toggle = async (teamId: string) => {
    const transferTargetTeamIds = selected.includes(teamId) ? selected.filter((id) => id !== teamId) : [...selected, teamId]
    const response = await run(
      (service, session) => service.patchTeam(session, { name: card.name, transferTargetTeamIds }),
      "Destinos de transferência atualizados."
    )
    if (response?.ok) await detail.reload()
  }
  return (
    <SettingsSection
      title="Times que recebem transferência"
      description="Para onde os leads deste time podem ser transferidos. Cada marcação já fica salva."
    >
      {options.length > 0 ? (
        <ul className="divide-y">
          {options.map((team) => (
            <li key={team.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-sm">
                <Checkbox checked={selected.includes(team.id)} disabled={isBusy} onCheckedChange={() => void toggle(team.id)} />
                <span className="min-w-0 break-words">{team.name}</span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Não há outro time para receber os leads.</p>
      )}
    </SettingsSection>
  )
}
