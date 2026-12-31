import { unmask } from "@/lib/masks"
import type { AccessEmailDispatchStatus } from "@/lib/team-member-access/access-history"
import {
  hasSameItems,
  toPermissionFlags,
  toPermissionList,
  type TeamAccessInput,
  type TeamLevel,
  type TeamPermission,
} from "@/lib/teams/team-access"
import type { DirectoryAccessSummary, DirectoryTeam, DirectoryUser } from "@/lib/teams/team-directory"
import type { PersonData } from "@/lib/teams/team-registration"
import { FUNCTION_LABELS, LEVEL_LABELS, PERMISSION_LABELS } from "./accessLabels"

export type UserSituation = "active" | "invited" | "undelivered"

export const SITUATION_LABELS = {
  active: { label: "Ativo", tone: "success" },
  invited: { label: "Convite enviado", tone: "info" },
  undelivered: { label: "E-mail não entregue", tone: "danger" },
} as const satisfies Record<UserSituation, { label: string; tone: "success" | "info" | "danger" }>

const UNDELIVERED: ReadonlySet<AccessEmailDispatchStatus> = new Set(["bounced", "complained", "suppressed", "failed"])

export function resolveSituation(summary: DirectoryAccessSummary | undefined): UserSituation {
  if (summary?.lastSignInAt) return "active"
  return summary?.lastEmail && UNDELIVERED.has(summary.lastEmail.status) ? "undelivered" : "invited"
}

export type UserFilters = {
  teams: string[]
  levels: string[]
  permissions: string[]
  situations: string[]
}

export const NO_FILTERS: UserFilters = { teams: [], levels: [], permissions: [], situations: [] }

export function countFilters(filters: UserFilters): number {
  return Object.values(filters).reduce((total, selected) => total + selected.length, 0)
}

export function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}

export function matchesSearch(user: Pick<DirectoryUser, "name" | "email" | "phone">, search: string): boolean {
  const term = normalizeText(search.trim())
  if (!term) return true
  if (normalizeText(`${user.name} ${user.email}`).includes(term)) return true
  const digits = unmask(term)
  return digits.length >= 3 && unmask(user.phone ?? "").includes(digits)
}

function includesAny(selected: string[], values: readonly string[]): boolean {
  return selected.length === 0 || values.some((value) => selected.includes(value))
}

export function filterUsers(input: {
  users: DirectoryUser[]
  search: string
  filters: UserFilters
  situationOf: (user: DirectoryUser) => UserSituation
}): DirectoryUser[] {
  const { users, search, filters, situationOf } = input
  return users.filter(
    (user) =>
      matchesSearch(user, search) &&
      includesAny(filters.teams, user.memberships.map((membership) => membership.teamId)) &&
      includesAny(filters.levels, user.isMaster ? ["master"] : user.memberships.map((membership) => membership.role)) &&
      includesAny(filters.permissions, user.memberships.flatMap((membership) => membership.permissions)) &&
      includesAny(filters.situations, [situationOf(user)])
  )
}

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)]
}

/** Mudar o nível tira só as permissões que o nível novo não comporta. */
export function withLevel(access: TeamAccessInput, role: TeamLevel): TeamAccessInput {
  return { ...access, role, permissions: toPermissionList(toPermissionFlags(role, access.permissions)) }
}

export function emptyAccess(teamId = ""): TeamAccessInput {
  return { teamId, role: "operator", functions: [], permissions: [] }
}

function listLabels(items: string[], labels: Record<string, { label: string }>): string {
  return items.map((item) => labels[item].label).join(", ") || "nenhuma"
}

function describeMembershipChange(teamName: string, before: TeamAccessInput, after: TeamAccessInput): string[] {
  const changes: string[] = []
  if (before.role !== after.role) {
    changes.push(`${teamName}: nível ${LEVEL_LABELS[before.role].label} → ${LEVEL_LABELS[after.role].label}`)
  }
  if (!hasSameItems(before.functions, after.functions)) {
    changes.push(`${teamName}: funções → ${listLabels(after.functions, FUNCTION_LABELS)}`)
  }
  if (!hasSameItems(before.permissions, after.permissions)) {
    changes.push(`${teamName}: permissões → ${listLabels(after.permissions, PERMISSION_LABELS)}`)
  }
  return changes
}

function describeEntry(teamName: string, access: TeamAccessInput): string {
  const permissions = access.permissions.map((permission: TeamPermission) => PERMISSION_LABELS[permission].label)
  const suffix = permissions.length > 0 ? `, com ${permissions.join(", ")}` : ""
  return `Entra no time ${teamName} como ${LEVEL_LABELS[access.role].label}${suffix}`
}

/** O que muda, em frases, para o gestor conferir antes de salvar. */
export function describeUserChanges(input: {
  before: { person: PersonData; memberships: TeamAccessInput[] }
  after: { person: PersonData; memberships: TeamAccessInput[] }
  teams: Pick<DirectoryTeam, "id" | "name">[]
}): string[] {
  const { before, after, teams } = input
  const teamName = (teamId: string) => teams.find((team) => team.id === teamId)?.name ?? "time"
  const changes: string[] = []
  if (after.person.name.trim() !== before.person.name) changes.push(`Nome: ${after.person.name.trim()}`)
  if (unmask(after.person.phone) !== unmask(before.person.phone)) changes.push(`Telefone: ${after.person.phone}`)
  if (after.person.email.trim().toLowerCase() !== before.person.email.toLowerCase()) {
    changes.push(`E-mail: ${after.person.email.trim().toLowerCase()}`)
  }
  for (const left of before.memberships) {
    if (!after.memberships.some((membership) => membership.teamId === left.teamId)) {
      changes.push(`Sai do time ${teamName(left.teamId)}`)
    }
  }
  for (const next of after.memberships) {
    const current = before.memberships.find((membership) => membership.teamId === next.teamId)
    changes.push(
      ...(current
        ? describeMembershipChange(teamName(next.teamId), current, next)
        : [describeEntry(teamName(next.teamId), next)])
    )
  }
  return changes
}
