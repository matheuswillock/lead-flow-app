"use client"

import { useState } from "react"
import { useParams } from "next/navigation"
import { ReadOnlyFieldset } from "@/app/[supabaseId]/components/ReadOnlyFieldset"
import { useIsReadOnlyAccess } from "@/app/[supabaseId]/components/useIsReadOnlyAccess"
import { useTeamContext } from "@/app/context/TeamContext"
import { useUserContext } from "@/app/context/UserContext"
import { Tabs, TabsContent } from "@/components/reui/tabs"
import type { DirectoryUser, TeamDirectory } from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { useTeamActions, useTeamResource } from "../context/useTeamSettings"
import type { DirectorySession } from "../services/ITeamDirectoryService"
import type { ITeamSettingsService } from "../services/ITeamSettingsService"
import { TeamScheduleSettingsSection } from "../teamScheduleSettings/components/TeamScheduleSettingsSection"
import { TeamScheduleSettingsProvider } from "../teamScheduleSettings/context/TeamScheduleSettingsContext"
import { resolveTeamCapabilities, type TeamCapabilities, type TeamCard } from "../utils/teamCards"
import { mergeMemberEdits, recordMemberEdits, type MemberEdits } from "../utils/teamMembers"
import { DialogPrimaryButton, DialogSecondaryButton, DirectoryDialog } from "./DirectoryDialog"
import { MembersPicker } from "./MembersPicker"
import { isValidTeamName } from "./TeamAppearanceFields"
import { AdvancedSection } from "./team-settings/AdvancedSection"
import { CustomFieldsSection } from "./team-settings/CustomFieldsSection"
import { GeneralSection } from "./team-settings/GeneralSection"
import { MembersSection } from "./team-settings/MembersSection"
import { StatusRulesSection } from "./team-settings/StatusRulesSection"
import { UnderlineTabsList, UnderlineTabsTrigger } from "./UnderlineTabs"

type SettingsTab = "geral" | "membros" | "regras" | "campos" | "agendamento" | "avancado"

const TAB_LABELS: Record<SettingsTab, string> = {
  geral: "Geral",
  membros: "Membros",
  regras: "Regras",
  campos: "Campos",
  agendamento: "Agendamento",
  avancado: "Avançado",
}

function visibleTabs({ canEdit, canConfigure, canSchedule }: TeamCapabilities): SettingsTab[] {
  return [
    ...(canEdit ? (["geral"] as const) : []),
    "membros",
    ...(canConfigure ? (["regras", "campos"] as const) : []),
    ...(canSchedule ? (["agendamento"] as const) : []),
    ...(canEdit ? (["avancado"] as const) : []),
  ]
}

const loadMembers = (service: ITeamSettingsService, session: DirectorySession) => service.getMembers(session)
const NO_USERS: DirectoryUser[] = []

type EditTeamDialogProps = { card: TeamCard; directory: TeamDirectory | null; onClose: () => void }

export function EditTeamDialog({ card, directory, onClose }: EditTeamDialogProps) {
  const { supabaseId } = useParams<{ supabaseId: string }>()
  const { user } = useUserContext()
  const { activeTeamId, refreshTeams, teams } = useTeamContext()
  const { isSaving, reload, updateTeam } = useTeamDirectory()
  const { isBusy: isRenaming, run } = useTeamActions(card.id)
  const detail = useTeamResource(card.id, loadMembers)
  const isReadOnly = useIsReadOnlyAccess()
  const capabilities = resolveTeamCapabilities(card, directory?.viewer.isMaster ?? false)
  const tabs = visibleTabs(capabilities)
  const [tab, setTab] = useState<SettingsTab>(tabs[0])
  // As abas visitadas continuam montadas: trocar de aba não descarta o que foi digitado.
  const [visited, setVisited] = useState<ReadonlySet<SettingsTab>>(() => new Set([tabs[0]]))
  const [appearance, setAppearance] = useState({ name: card.name, color: card.color, icon: card.icon })
  const [memberEdits, setMemberEdits] = useState<MemberEdits>({})

  const users = directory?.users ?? NO_USERS
  const people = users.filter((person) => !person.isLocked)
  const members = mergeMemberEdits(people, card.id, memberEdits)
  const picksMembers = capabilities.canEdit && card.team?.canManageUsers === true
  const isOnlyOwnTeam = card.id === activeTeamId && teams.filter((team) => team.masterId === user?.id).length <= 1
  const isBusy = isSaving || isRenaming

  const openTab = (next: string) => {
    setTab(next as SettingsTab)
    setVisited((current) => new Set([...current, next as SettingsTab]))
  }
  const refreshAll = async () => {
    reload()
    await Promise.all([detail.reload(), refreshTeams()])
  }
  const leave = async () => {
    onClose()
    reload()
    await refreshTeams()
  }
  const save = async () => {
    const name = appearance.name.trim()
    if (card.team) {
      const wasSaved = await updateTeam(card.id, {
        ...appearance,
        name,
        ...(picksMembers ? { members: Object.entries(members).map(([profileId, role]) => ({ profileId, role })) } : {}),
      })
      if (wasSaved) onClose()
      return
    }
    const response = await run((service, session) => service.patchTeam(session, { name }), "Alterações salvas.")
    if (!response?.ok) return
    await refreshTeams()
    onClose()
  }

  const sections: Record<SettingsTab, () => React.ReactNode> = {
    geral: () => (
      <GeneralSection card={card} detail={detail} appearance={appearance} onAppearanceChange={setAppearance} />
    ),
    membros: () => (
      <MembersSection
        teamId={card.id}
        detail={detail}
        canRemove={detail.data?.canManageMembers === true}
        listedIds={new Set(users.map((person) => person.id))}
        onMembersChange={refreshAll}
        picker={
          picksMembers && (
            <MembersPicker
              people={people}
              fixedCount={
                users.filter((person) => person.isLocked && person.memberships.some((item) => item.teamId === card.id)).length
              }
              members={members}
              onChange={(next) => setMemberEdits((edits) => recordMemberEdits(edits, members, next))}
            />
          )
        }
      />
    ),
    regras: () => <StatusRulesSection teamId={card.id} isReadOnly={isReadOnly} />,
    campos: () => <CustomFieldsSection teamId={card.id} />,
    agendamento: () => (
      <TeamScheduleSettingsProvider supabaseId={supabaseId} teamId={card.id}>
        <TeamScheduleSettingsSection />
      </TeamScheduleSettingsProvider>
    ),
    avancado: () => (
      <AdvancedSection
        card={card}
        detail={detail}
        canTransfer={capabilities.isOwner}
        canDelete={!isOnlyOwnTeam}
        onTeamGone={leave}
      />
    ),
  }
  const hasFooter = tab === "geral" || (tab === "membros" && picksMembers)

  return (
    <Tabs value={tab} onValueChange={openTab}>
      <DirectoryDialog
        title={card.name}
        onClose={onClose}
        isBusy={isBusy}
        className="sm:h-[42rem] sm:max-w-3xl"
        tabs={
          <UnderlineTabsList aria-label="Configurações do time" className="shrink-0 px-2 sm:px-3">
            {tabs.map((value) => (
              <UnderlineTabsTrigger key={value} value={value}>
                {TAB_LABELS[value]}
              </UnderlineTabsTrigger>
            ))}
          </UnderlineTabsList>
        }
        footer={
          hasFooter && (
            <>
              <DialogSecondaryButton onClick={onClose} disabled={isBusy}>
                Cancelar
              </DialogSecondaryButton>
              <DialogPrimaryButton onClick={() => void save()} disabled={isReadOnly || isBusy || !isValidTeamName(appearance.name)}>
                {isBusy ? "Salvando…" : "Salvar alterações"}
              </DialogPrimaryButton>
            </>
          )
        }
      >
        <ReadOnlyFieldset readOnly={isReadOnly}>
          {tabs
            .filter((value) => visited.has(value))
            .map((value) => (
              <TabsContent key={value} value={value} forceMount className="mt-0 data-[state=inactive]:hidden">
                {sections[value]()}
              </TabsContent>
            ))}
        </ReadOnlyFieldset>
      </DirectoryDialog>
    </Tabs>
  )
}
