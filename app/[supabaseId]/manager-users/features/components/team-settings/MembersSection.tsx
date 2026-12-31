"use client"

import { useState } from "react"
import { Trash2, Undo2 } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { getStaffBadgeLabels } from "@/lib/backoffice/staff-badge"
import { useTeamActions, type TeamResource } from "../../context/useTeamSettings"
import type { TeamMemberDetail, TeamMembersDetail } from "../../services/ITeamSettingsService"
import { FUNCTION_LABELS } from "../../utils/accessLabels"
import { ConfirmDialog } from "../DirectoryDialog"
import { LevelBadge } from "../StatusBadges"
import { ExternalMemberInvite } from "./ExternalMemberInvite"
import { ResourceState, SettingsSection } from "./SettingsSection"

type MembersSectionProps = {
  teamId: string
  detail: TeamResource<TeamMembersDetail>
  /** Seleção de pessoas da conta, quando a pessoa administra os usuários deste time. */
  picker?: React.ReactNode
  /** Quem já aparece na seleção acima não se repete em "Já fizeram parte da equipe". */
  listedIds: ReadonlySet<string>
  canRemove: boolean
  onMembersChange: () => Promise<void>
}

export function MembersSection({ teamId, detail, picker, listedIds, canRemove, onMembersChange }: MembersSectionProps) {
  const { data } = detail
  if (!data) return <ResourceState resource={detail} label="Carregando membros" />
  const staff = data.members.filter((member) => member.isCorretorStudioStaff)
  const former = data.eligibleProfiles.filter((profile) => !listedIds.has(profile.id))
  return (
    <div className="flex flex-col gap-8">
      {picker ?? (
        <SettingsSection title={`Membros (${data.members.length})`}>
          <MemberList teamId={teamId} members={data.members} canRemove={canRemove} onRemoved={onMembersChange} />
        </SettingsSection>
      )}
      {picker && staff.length > 0 && (
        <SettingsSection title="Equipe Corretor Studio" description="Acesso de suporte, que não pode ser removido por aqui.">
          <MemberList teamId={teamId} members={staff} canRemove={false} onRemoved={onMembersChange} />
        </SettingsSection>
      )}
      {data.canManageMembers && former.length > 0 && (
        <FormerMembers teamId={teamId} people={former} onRestored={onMembersChange} />
      )}
      {data.canManageMembers && <ExternalMemberInvite teamId={teamId} onInvited={onMembersChange} />}
    </div>
  )
}

function MemberBadges({ member }: { member: TeamMemberDetail }) {
  if (member.isCorretorStudioStaff) {
    return getStaffBadgeLabels(member.functions).map((label) => (
      <Badge key={label} variant="outline" radius="full">
        {label}
      </Badge>
    ))
  }
  return (
    <>
      <LevelBadge level={member.isMaster ? "master" : member.role} />
      {member.functions.map((fn) => (
        <Badge key={fn} variant="outline" radius="full">
          {FUNCTION_LABELS[fn].label}
        </Badge>
      ))}
    </>
  )
}

type MemberListProps = { teamId: string; members: TeamMemberDetail[]; canRemove: boolean; onRemoved: () => Promise<void> }

function MemberList({ teamId, members, canRemove, onRemoved }: MemberListProps) {
  const { isBusy, run } = useTeamActions(teamId)
  const [leaving, setLeaving] = useState<TeamMemberDetail | null>(null)
  if (members.length === 0) return <p className="text-sm text-muted-foreground">Nenhum membro neste time ainda.</p>
  const remove = async (member: TeamMemberDetail) => {
    const response = await run(
      (service, session) => service.removeMember(session, member.profileId),
      `${member.name} saiu do time.`
    )
    if (!response?.ok) return
    setLeaving(null)
    await onRemoved()
  }
  return (
    <>
      <ul className="divide-y">
        {members.map((member) => (
          <li key={member.id} className="flex items-center gap-3 py-3">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
              <span className="font-medium break-words">{member.name}</span>
              <span className="text-muted-foreground [overflow-wrap:anywhere]">{member.email}</span>
              <span className="mt-1 flex flex-wrap gap-1.5">
                <MemberBadges member={member} />
              </span>
            </div>
            {canRemove && !member.isMaster && !member.isCorretorStudioStaff && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remover ${member.name} do time`}
                disabled={isBusy}
                onClick={() => setLeaving(member)}
              >
                <Trash2 />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {leaving && (
        <ConfirmDialog
          title={`Remover ${leaving.name} do time?`}
          confirmLabel="Remover do time"
          isBusy={isBusy}
          onCancel={() => setLeaving(null)}
          onConfirm={() => void remove(leaving)}
        >
          A pessoa perde o acesso a este time. Os leads dela continuam no time, sem responsável.
        </ConfirmDialog>
      )}
    </>
  )
}

type FormerMembersProps = { teamId: string; people: TeamMembersDetail["eligibleProfiles"]; onRestored: () => Promise<void> }

function FormerMembers({ teamId, people, onRestored }: FormerMembersProps) {
  const { isBusy, run } = useTeamActions(teamId)
  const restore = async (profileId: string, name: string) => {
    const response = await run((service, session) => service.addMember(session, profileId), `${name} voltou para o time.`)
    if (response?.ok) await onRestored()
  }
  return (
    <SettingsSection title="Já fizeram parte da equipe" description="Traga a pessoa de volta sem refazer o cadastro.">
      <ul className="divide-y">
        {people.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5 text-sm">
              <span className="font-medium break-words">{person.name}</span>
              <span className="text-muted-foreground [overflow-wrap:anywhere]">{person.email}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              aria-label={`Trazer ${person.name} de volta`}
              disabled={isBusy}
              onClick={() => void restore(person.id, person.name)}
            >
              <Undo2 data-icon="inline-start" />
              Trazer de volta
            </Button>
          </li>
        ))}
      </ul>
    </SettingsSection>
  )
}
