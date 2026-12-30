/** Níveis, funções e permissões de um usuário dentro de um time. Fonte única para tela e servidor. */
export const TEAM_LEVELS = ["manager", "backoffice", "operator"] as const
export type TeamLevel = (typeof TEAM_LEVELS)[number]

export const TEAM_FUNCTIONS = ["SDR", "CLOSER"] as const
export type TeamFunction = (typeof TEAM_FUNCTIONS)[number]

export const TEAM_PERMISSIONS = [
  "canCreateAccountUsers",
  "canManageAccountTeams",
  "canManageTeamWhatsApp",
  "canTransferAccountLeads",
  "canViewAllTeams",
] as const
export type TeamPermission = (typeof TEAM_PERMISSIONS)[number]
export type TeamPermissionFlags = Record<TeamPermission, boolean>

const PERMISSIONS_BY_LEVEL: Readonly<Record<TeamLevel, readonly TeamPermission[]>> = {
  manager: TEAM_PERMISSIONS,
  backoffice: ["canTransferAccountLeads", "canViewAllTeams"],
  operator: [],
}

export type TeamAccessInput = {
  teamId: string
  role: TeamLevel
  functions: TeamFunction[]
  permissions: TeamPermission[]
}

export function permissionsAllowedFor(level: TeamLevel): readonly TeamPermission[] {
  return PERMISSIONS_BY_LEVEL[level]
}

/** Descarta o que o nível não comporta: mudar para Operator tira as permissões de Manager. */
export function toPermissionFlags(level: TeamLevel, requested: readonly TeamPermission[]): TeamPermissionFlags {
  const allowed = permissionsAllowedFor(level)
  const isGranted = (permission: TeamPermission) => allowed.includes(permission) && requested.includes(permission)
  return {
    canCreateAccountUsers: isGranted("canCreateAccountUsers"),
    canManageAccountTeams: isGranted("canManageAccountTeams"),
    canManageTeamWhatsApp: isGranted("canManageTeamWhatsApp"),
    canTransferAccountLeads: isGranted("canTransferAccountLeads"),
    canViewAllTeams: isGranted("canViewAllTeams"),
  }
}

export function toPermissionList(flags: Partial<TeamPermissionFlags>): TeamPermission[] {
  return TEAM_PERMISSIONS.filter((permission) => flags[permission] === true)
}

export function hasSameItems(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((item) => right.includes(item))
}
