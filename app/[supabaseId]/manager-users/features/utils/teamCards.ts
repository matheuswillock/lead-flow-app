import type { TeamSummary } from "@/app/context/TeamContext"
import { DEFAULT_TEAM_COLOR, DEFAULT_TEAM_ICON, type TeamColorKey, type TeamIconKey } from "@/lib/teams/team-appearance"
import type { DirectoryTeam } from "@/lib/teams/team-directory"
import type { TeamLevel } from "@/lib/teams/team-access"
import { isManagerLikeRole } from "@/lib/roles"
import { normalizeText } from "./directoryUsers"

/** Um time na aba Times: o que o gestor administra e o vínculo da própria pessoa com ele. */
export type TeamCard = {
  id: string
  name: string
  color: TeamColorKey
  icon: TeamIconKey
  /** Ausente quando a pessoa só participa do time. */
  team?: DirectoryTeam
  /** Ausente quando o gestor administra o time sem ser membro. */
  membership?: TeamSummary
  /** Nível da própria pessoa neste time. */
  level?: TeamLevel | "master"
}

export type TeamFilters = { levels: string[]; joined: { from: string; to: string } }

export const NO_TEAM_FILTERS: TeamFilters = { levels: [], joined: { from: "", to: "" } }

export function hasTeamFilters({ levels, joined }: TeamFilters): boolean {
  return levels.length > 0 || Boolean(joined.from)
}

/** Junta os times administrados com os demais de que a pessoa participa, para ninguém perder a troca de time. */
export function buildTeamCards(directoryTeams: DirectoryTeam[], memberships: TeamSummary[], profileId: string): TeamCard[] {
  const active = memberships.filter((membership) => !membership.isPending)
  const managedIds = new Set(directoryTeams.map((team) => team.id))
  const levelIn = (membership?: TeamSummary): TeamCard["level"] =>
    (membership?.masterId === profileId ? "master" : membership?.role)
  return [
    ...directoryTeams.map((team) => {
      const membership = active.find((item) => item.id === team.id)
      const { id, name, color, icon } = team
      return { id, name, color, icon, team, membership, level: levelIn(membership) }
    }),
    ...active
      .filter((membership) => !managedIds.has(membership.id))
      .map((membership) => ({
        id: membership.id,
        name: membership.name,
        color: DEFAULT_TEAM_COLOR,
        icon: DEFAULT_TEAM_ICON,
        membership,
        level: levelIn(membership),
      })),
  ]
}

const DATE_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" })

function matchesPeriod(isoDate: string | undefined, { from, to }: TeamFilters["joined"]): boolean {
  if (!from) return true
  if (!isoDate) return false
  const day = DATE_KEY.format(new Date(isoDate))
  return day >= from && (!to || day <= to)
}

export function filterTeamCards(cards: TeamCard[], search: string, filters: TeamFilters): TeamCard[] {
  const term = normalizeText(search.trim())
  return cards.filter(
    ({ name, level, membership }) =>
      normalizeText(name).includes(term) &&
      (filters.levels.length === 0 || (level !== undefined && filters.levels.includes(level))) &&
      matchesPeriod(membership?.membershipCreatedAt, filters.joined)
  )
}

export type TeamCapabilities = {
  /** Transferir o time para outro master. */
  isOwner: boolean
  /** Nome, aparência, time padrão, exclusão. */
  canEdit: boolean
  /** Regras de status e campos personalizados. */
  canConfigure: boolean
  canSchedule: boolean
  canOpen: boolean
}

/** `isAccountMaster`: quem abriu a tela é o master da conta dos times administrados. */
export function resolveTeamCapabilities({ team, membership, level }: TeamCard, isAccountMaster: boolean): TeamCapabilities {
  const isOwner = level === "master" || (team !== undefined && isAccountMaster)
  const canEdit = team?.canEdit ?? (isOwner || membership?.canManageAccountTeams === true)
  const canConfigure = isOwner || isManagerLikeRole(membership?.role)
  const canSchedule = isOwner || membership?.role === "manager"
  return { isOwner, canEdit, canConfigure, canSchedule, canOpen: canEdit || canConfigure }
}
