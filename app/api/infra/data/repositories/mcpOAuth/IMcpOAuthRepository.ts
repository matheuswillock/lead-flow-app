import type { UserFunction, UserRole } from "@prisma/client"

export type McpOAuthClientRecord = {
  id: string
  clientId: string
  clientSecret: string | null
  name: string
  redirectUris: string[]
}

export type TeamMcpOAuthGrantRecord = {
  id: string
  teamId: string
  teamIds: string[]
  profileId: string
  clientId: string
  resource: string | null
  scopes: string[]
  refreshTokenHash: string | null
  revokedAt: Date | null
  lastUsedAt: Date | null
  createdAt: Date
  clientName?: string
  profileName?: string | null
  profileEmail?: string | null
  /** Papel do membro no time da listagem (manager, backoffice ou operator). */
  memberRole?: string | null
  /** Funções do membro no time (SDR, CLOSER). */
  memberFunctions?: string[]
}

export type McpOAuthAuthorizationCodeRecord = {
  id: string
  codeHash: string
  clientId: string
  profileId: string
  teamId: string
  teamIds: string[]
  redirectUri: string
  resource: string | null
  codeChallenge: string
  scopes: string[]
  expiresAt: Date
  consumedAt: Date | null
}

export type McpAccessLookupResult = {
  grant: TeamMcpOAuthGrantRecord
  profile: {
    id: string
    supabaseId: string
    email: string | null
    fullName: string | null
    isMaster: boolean
    managerId: string | null
    timezone: string | null
    deletedAt: Date | null
  }
  team: {
    id: string
    name: string
    masterId: string
    deletedAt: Date | null
  }
  teamMember: {
    role: UserRole
    functions: UserFunction[]
    canCreateAccountUsers: boolean
    canManageAccountTeams: boolean
    canTransferAccountLeads: boolean
    canViewAllTeams: boolean
  }
}

export type McpAuthorizedTeamLookup = {
  team: {
    id: string
    name: string
    masterId: string
    deletedAt: Date | null
  }
  teamMember: {
    role: UserRole
    functions: UserFunction[]
    canCreateAccountUsers: boolean
    canManageAccountTeams: boolean
    canTransferAccountLeads: boolean
    canViewAllTeams: boolean
  }
}

export type McpMultiTeamAccessLookupResult = {
  grant: TeamMcpOAuthGrantRecord
  profile: McpAccessLookupResult["profile"]
  authorizedTeams: McpAuthorizedTeamLookup[]
}

export interface IMcpOAuthRepository {
  createClient(input: {
    clientId: string
    clientSecret: string | null
    name: string
    redirectUris: string[]
  }): Promise<McpOAuthClientRecord>

  findClientByClientId(clientId: string): Promise<McpOAuthClientRecord | null>

  createAuthorizationCode(input: {
    codeHash: string
    clientId: string
    profileId: string
    teamId: string
    teamIds: string[]
    redirectUri: string
    resource: string | null
    codeChallenge: string
    scopes: string[]
    expiresAt: Date
  }): Promise<void>

  consumeAuthorizationCode(codeHash: string): Promise<McpOAuthAuthorizationCodeRecord | null>

  upsertGrant(input: {
    teamId: string
    teamIds: string[]
    profileId: string
    clientId: string
    resource: string | null
    scopes: string[]
    refreshTokenHash: string
  }): Promise<TeamMcpOAuthGrantRecord>

  findActiveGrantByRefreshTokenHash(refreshTokenHash: string): Promise<TeamMcpOAuthGrantRecord | null>

  rotateGrantRefreshToken(grantId: string, refreshTokenHash: string): Promise<void>

  findAccessContext(grantId: string, teamId: string, profileId: string): Promise<McpAccessLookupResult | null>

  findAccessContexts(
    grantId: string,
    teamIds: string[],
    profileId: string
  ): Promise<McpMultiTeamAccessLookupResult | null>

  touchGrantLastUsed(grantId: string): Promise<void>

  listActiveGrantsByTeam(teamId: string): Promise<TeamMcpOAuthGrantRecord[]>

  revokeGrantForTeam(grantId: string, teamId: string): Promise<boolean>

  findProfileWithTeamsBySupabaseId(supabaseId: string): Promise<{
    id: string
    fullName: string | null
    email: string | null
    teams: Array<{ id: string; name: string; role: string }>
  } | null>

  isProfileMemberOfTeam(supabaseId: string, teamId: string): Promise<string | null>

  isProfileMemberOfTeams(supabaseId: string, teamIds: string[]): Promise<string | null>
}
