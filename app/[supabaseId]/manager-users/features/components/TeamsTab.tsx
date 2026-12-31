"use client"

import { useMemo, useState } from "react"
import { Plus, Users } from "lucide-react"
import { useTeamContext } from "@/app/context/TeamContext"
import { useUserContext } from "@/app/context/UserContext"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"
import { cn } from "@/lib/utils"
import type { TeamDirectory } from "@/lib/teams/team-directory"
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { FUNCTION_LABELS } from "../utils/accessLabels"
import { queryToTeamFilters, teamFiltersToQuery } from "../utils/directoryFilterQuery"
import { formatDay, plural } from "../utils/directoryFormat"
import { buildTeamCards, filterTeamCards, hasTeamFilters, NO_TEAM_FILTERS, resolveTeamCapabilities, type TeamCard } from "../utils/teamCards"
import { buildTeamFilterFields } from "./directoryFilterFields"
import { DirectoryToolbar } from "./DirectoryToolbar"
import { NoResults } from "./NoResults"
import { LevelBadge } from "./StatusBadges"
import { TeamMark } from "./TeamMark"

type TeamsTabProps = {
  /** Nulo quando a pessoa só participa de times e não administra nenhum. */
  directory: TeamDirectory | null
  onEdit: (card: TeamCard) => void
  onCreate: () => void
}

/** Times administrados mais os times de que a pessoa participa. */
export function useTeamCards(directory: TeamDirectory | null): TeamCard[] {
  const { user } = useUserContext()
  const { teams } = useTeamContext()
  return useMemo(() => buildTeamCards(directory?.teams ?? [], teams, user?.id ?? ""), [directory, teams, user?.id])
}

export function TeamsTab({ directory, onEdit, onCreate }: TeamsTabProps) {
  const { reload } = useTeamDirectory()
  const { refreshTeams } = useTeamContext()
  const cards = useTeamCards(directory)
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState(NO_TEAM_FILTERS)
  const found = filterTeamCards(cards, search, filters)
  const isMaster = directory?.viewer.isMaster ?? false

  if (cards.length === 0) return <NoTeams onCreate={directory?.viewer.canManageTeams ? onCreate : undefined} />
  return (
    <div className="flex flex-col gap-4">
      <DirectoryToolbar
        search={{ label: "Buscar time", placeholder: "Nome do time", value: search, onChange: setSearch }}
        filters={filters}
        hasFilters={hasTeamFilters(filters)}
        toQuery={teamFiltersToQuery}
        fromQuery={queryToTeamFilters}
        buildFields={buildTeamFilterFields}
        onFiltersChange={setFilters}
        onClearFilters={() => setFilters(NO_TEAM_FILTERS)}
        onRefresh={() => {
          reload()
          void refreshTeams()
        }}
      />
      {found.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {found.map((card) => (
            <TeamCardItem
              key={card.id}
              card={card}
              onEdit={resolveTeamCapabilities(card, isMaster).canOpen ? () => onEdit(card) : undefined}
            />
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border bg-card">
          <NoResults
            title="Nenhum time encontrado"
            onClear={() => {
              setSearch("")
              setFilters(NO_TEAM_FILTERS)
            }}
          />
        </div>
      )}
    </div>
  )
}

function NoTeams({ onCreate }: { onCreate?: () => void }) {
  return (
    <Empty className="min-h-80">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Users />
        </EmptyMedia>
        <EmptyTitle>Nenhum time ainda</EmptyTitle>
        <EmptyDescription>Os times separam os leads, a agenda e o acesso de cada grupo de pessoas.</EmptyDescription>
      </EmptyHeader>
      {onCreate && (
        <EmptyContent>
          <ReadOnlyActionGuard>
            <Button type="button" onClick={onCreate}>
              <Plus data-icon="inline-start" />
              Criar time
            </Button>
          </ReadOnlyActionGuard>
        </EmptyContent>
      )}
    </Empty>
  )
}

function TeamCardItem({ card, onEdit }: { card: TeamCard; onEdit?: () => void }) {
  const { color, icon, level, membership, name, team } = card
  return (
    <li
      className={cn(
        "relative flex flex-col gap-4 rounded-xl border bg-card p-4 transition-colors",
        onEdit && "focus-within:border-ring hover:border-ring"
      )}
    >
      <div className="flex items-center gap-3">
        <TeamMark color={color} icon={icon} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-base font-semibold break-words">
            {onEdit ? (
              // A área de clique cobre o cartão inteiro; o botão de trocar de time fica por cima dela.
              <button
                type="button"
                aria-label={`Editar o time ${name}`}
                className="text-left outline-none max-lg:-my-2.5 max-lg:min-h-11 max-lg:min-w-11 after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
                onClick={onEdit}
              >
                {name}
              </button>
            ) : (
              name
            )}
          </h2>
          <p className="text-sm text-muted-foreground">
            {team
              ? plural(team.memberCount, "membro", "membros")
              : (membership?.associateAccountName ?? "Você participa deste time")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {level && <LevelBadge level={level} />}
        {membership?.functions?.map((fn) => (
          <Badge key={fn} variant="outline" radius="full">
            {FUNCTION_LABELS[fn as keyof typeof FUNCTION_LABELS]?.label ?? fn}
          </Badge>
        ))}
        {membership?.isDefault && (
          <Badge variant="outline" radius="full">
            Time padrão
          </Badge>
        )}
        {membership?.isAssociateAccount && (
          <Badge variant="outline" radius="full">
            Associado
          </Badge>
        )}
      </div>
      <div className="mt-auto flex min-h-14 items-center justify-between gap-3 border-t pt-3 text-sm text-muted-foreground">
        <span className="flex flex-col gap-0.5">
          {team && (
            <span>
              {team.sdrCount} SDR · {team.closerCount} Closer
            </span>
          )}
          {membership && <span>Desde {formatDay(membership.membershipCreatedAt)}</span>}
        </span>
        {membership && <UseTeamButton teamId={card.id} name={name} />}
      </div>
    </li>
  )
}

function UseTeamButton({ teamId, name }: { teamId: string; name: string }) {
  const { activeTeamId, setActiveTeamId } = useTeamContext()
  const [isSwitching, setIsSwitching] = useState(false)
  if (teamId === activeTeamId) return <span className="font-medium text-foreground">Em uso</span>
  const use = async () => {
    setIsSwitching(true)
    await setActiveTeamId(teamId)
    setIsSwitching(false)
  }
  return (
    <Button
      type="button"
      variant="outline"
      className="relative shrink-0"
      aria-label={`Usar o time ${name}`}
      disabled={isSwitching}
      onClick={() => void use()}
    >
      Usar este time
    </Button>
  )
}
