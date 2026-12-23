import { prisma } from "@/app/api/infra/data/prisma"
import type {
  IMcpOAuthRepository,
  McpAccessLookupResult,
  McpMultiTeamAccessLookupResult,
  McpOAuthAuthorizationCodeRecord,
  McpOAuthClientRecord,
  TeamMcpOAuthGrantRecord,
} from "./IMcpOAuthRepository"

function resolveNormalizedTeamIds(primaryTeamId: string, teamIds?: string[] | null): string[] {
  const candidates = Array.isArray(teamIds) && teamIds.length > 0 ? teamIds : [primaryTeamId]
  return Array.from(new Set(candidates.filter(Boolean)))
}

export class McpOAuthRepository implements IMcpOAuthRepository {
  async createClient(input: {
    clientId: string
    clientSecret: string | null
    name: string
    redirectUris: string[]
  }): Promise<McpOAuthClientRecord> {
    return prisma.mcpOAuthClient.create({
      data: {
        clientId: input.clientId,
        clientSecret: input.clientSecret,
        name: input.name,
        redirectUris: input.redirectUris,
      },
      select: {
        id: true,
        clientId: true,
        clientSecret: true,
        name: true,
        redirectUris: true,
      },
    })
  }

  async findClientByClientId(clientId: string): Promise<McpOAuthClientRecord | null> {
    return prisma.mcpOAuthClient.findUnique({
      where: { clientId },
      select: {
        id: true,
        clientId: true,
        clientSecret: true,
        name: true,
        redirectUris: true,
      },
    })
  }

  async createAuthorizationCode(input: {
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
  }): Promise<void> {
    const normalizedTeamIds = resolveNormalizedTeamIds(input.teamId, input.teamIds)
    await prisma.mcpOAuthAuthorizationCode.create({
      data: {
        codeHash: input.codeHash,
        clientId: input.clientId,
        profileId: input.profileId,
        teamId: normalizedTeamIds[0] ?? input.teamId,
        teamIds: normalizedTeamIds,
        redirectUri: input.redirectUri,
        resource: input.resource,
        codeChallenge: input.codeChallenge,
        scopes: input.scopes,
        expiresAt: input.expiresAt,
      },
    })
  }

  async consumeAuthorizationCode(codeHash: string): Promise<McpOAuthAuthorizationCodeRecord | null> {
    const existing = await prisma.mcpOAuthAuthorizationCode.findUnique({
      where: { codeHash },
      select: {
        id: true,
        codeHash: true,
        clientId: true,
        profileId: true,
        teamId: true,
        teamIds: true,
        redirectUri: true,
        resource: true,
        codeChallenge: true,
        scopes: true,
        expiresAt: true,
        consumedAt: true,
      },
    })

    if (!existing || existing.consumedAt || existing.expiresAt.getTime() < Date.now()) {
      return null
    }

    const updated = await prisma.mcpOAuthAuthorizationCode.updateMany({
      where: { id: existing.id, consumedAt: null },
      data: { consumedAt: new Date() },
    })

    if (updated.count === 0) {
      return null
    }

    return {
      ...existing,
      teamIds: resolveNormalizedTeamIds(existing.teamId, existing.teamIds),
    }
  }

  async upsertGrant(input: {
    teamId: string
    teamIds: string[]
    profileId: string
    clientId: string
    resource: string | null
    scopes: string[]
    refreshTokenHash: string
  }): Promise<TeamMcpOAuthGrantRecord> {
    const normalizedTeamIds = resolveNormalizedTeamIds(input.teamId, input.teamIds)
    const primaryTeamId = normalizedTeamIds[0] ?? input.teamId

    const row = await prisma.teamMcpOAuthGrant.upsert({
      where: {
        teamId_profileId_clientId: {
          teamId: primaryTeamId,
          profileId: input.profileId,
          clientId: input.clientId,
        },
      },
      create: {
        teamId: primaryTeamId,
        teamIds: normalizedTeamIds,
        profileId: input.profileId,
        clientId: input.clientId,
        resource: input.resource,
        scopes: input.scopes,
        refreshTokenHash: input.refreshTokenHash,
      },
      update: {
        teamIds: normalizedTeamIds,
        resource: input.resource,
        scopes: input.scopes,
        refreshTokenHash: input.refreshTokenHash,
        revokedAt: null,
      },
      select: {
        id: true,
        teamId: true,
        teamIds: true,
        profileId: true,
        clientId: true,
        resource: true,
        scopes: true,
        refreshTokenHash: true,
        revokedAt: true,
        lastUsedAt: true,
        createdAt: true,
      },
    })

    return {
      ...row,
      teamIds: resolveNormalizedTeamIds(row.teamId, row.teamIds),
    }
  }

  async findActiveGrantByRefreshTokenHash(
    refreshTokenHash: string
  ): Promise<TeamMcpOAuthGrantRecord | null> {
    const row = await prisma.teamMcpOAuthGrant.findFirst({
      where: {
        refreshTokenHash,
        revokedAt: null,
      },
      select: {
        id: true,
        teamId: true,
        teamIds: true,
        profileId: true,
        clientId: true,
        resource: true,
        scopes: true,
        refreshTokenHash: true,
        revokedAt: true,
        lastUsedAt: true,
        createdAt: true,
      },
    })

    if (!row) return null
    return {
      ...row,
      teamIds: resolveNormalizedTeamIds(row.teamId, row.teamIds),
    }
  }

  async rotateGrantRefreshToken(grantId: string, refreshTokenHash: string): Promise<void> {
    await prisma.teamMcpOAuthGrant.update({
      where: { id: grantId },
      data: { refreshTokenHash },
    })
  }

  async findAccessContext(
    grantId: string,
    teamId: string,
    profileId: string
  ): Promise<McpAccessLookupResult | null> {
    const grant = await prisma.teamMcpOAuthGrant.findFirst({
      where: {
        id: grantId,
        teamId,
        profileId,
        revokedAt: null,
      },
      select: {
        id: true,
        teamId: true,
        teamIds: true,
        profileId: true,
        clientId: true,
        resource: true,
        scopes: true,
        refreshTokenHash: true,
        revokedAt: true,
        lastUsedAt: true,
        createdAt: true,
        profile: {
          select: {
            id: true,
            supabaseId: true,
            email: true,
            fullName: true,
            isMaster: true,
            managerId: true,
            timezone: true,
            deletedAt: true,
          },
        },
        team: {
          select: {
            id: true,
            name: true,
            masterId: true,
            deletedAt: true,
          },
        },
      },
    })

    if (!grant || grant.profile.deletedAt || grant.team.deletedAt || !grant.profile.supabaseId) {
      return null
    }

    const teamMember = await prisma.teamMember.findFirst({
      where: {
        teamId,
        profileId,
      },
      select: {
        role: true,
        functions: true,
        canCreateAccountUsers: true,
        canManageAccountTeams: true,
        canTransferAccountLeads: true,
        canViewAllTeams: true,
      },
    })

    if (!teamMember) {
      return null
    }

    const grantTeamIds = resolveNormalizedTeamIds(grant.teamId, grant.teamIds)

    return {
      grant: {
        id: grant.id,
        teamId: grant.teamId,
        teamIds: grantTeamIds,
        profileId: grant.profileId,
        clientId: grant.clientId,
        resource: grant.resource,
        scopes: grant.scopes,
        refreshTokenHash: grant.refreshTokenHash,
        revokedAt: grant.revokedAt,
        lastUsedAt: grant.lastUsedAt,
        createdAt: grant.createdAt,
      },
      profile: {
        ...grant.profile,
        supabaseId: grant.profile.supabaseId,
      },
      team: grant.team,
      teamMember,
    }
  }

  async findAccessContexts(
    grantId: string,
    teamIds: string[],
    profileId: string
  ): Promise<McpMultiTeamAccessLookupResult | null> {
    const requestedTeamIds = Array.from(new Set(teamIds.filter(Boolean)))
    if (requestedTeamIds.length === 0) return null

    const grant = await prisma.teamMcpOAuthGrant.findFirst({
      where: {
        id: grantId,
        profileId,
        revokedAt: null,
      },
      select: {
        id: true,
        teamId: true,
        teamIds: true,
        profileId: true,
        clientId: true,
        resource: true,
        scopes: true,
        refreshTokenHash: true,
        revokedAt: true,
        lastUsedAt: true,
        createdAt: true,
        profile: {
          select: {
            id: true,
            supabaseId: true,
            email: true,
            fullName: true,
            isMaster: true,
            managerId: true,
            timezone: true,
            deletedAt: true,
          },
        },
      },
    })

    if (!grant || grant.profile.deletedAt || !grant.profile.supabaseId) {
      return null
    }

    const grantTeamIds = resolveNormalizedTeamIds(grant.teamId, grant.teamIds)
    const allowedTeamIds = requestedTeamIds.filter((id) => grantTeamIds.includes(id))
    if (allowedTeamIds.length === 0) {
      return null
    }

    const memberships = await prisma.teamMember.findMany({
      where: {
        profileId,
        teamId: { in: allowedTeamIds },
        team: { deletedAt: null },
      },
      select: {
        role: true,
        functions: true,
        canCreateAccountUsers: true,
        canManageAccountTeams: true,
        canTransferAccountLeads: true,
        canViewAllTeams: true,
        team: {
          select: {
            id: true,
            name: true,
            masterId: true,
            deletedAt: true,
          },
        },
      },
    })

    if (memberships.length === 0) {
      return null
    }

    const byTeamId = new Map(memberships.map((m) => [m.team.id, m]))
    const orderedTeams = allowedTeamIds
      .map((id) => byTeamId.get(id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .map((m) => ({
        team: m.team,
        teamMember: {
          role: m.role,
          functions: m.functions,
          canCreateAccountUsers: m.canCreateAccountUsers,
          canManageAccountTeams: m.canManageAccountTeams,
          canTransferAccountLeads: m.canTransferAccountLeads,
          canViewAllTeams: m.canViewAllTeams,
        },
      }))

    if (orderedTeams.length === 0) {
      return null
    }

    return {
      grant: {
        id: grant.id,
        teamId: grant.teamId,
        teamIds: grantTeamIds,
        profileId: grant.profileId,
        clientId: grant.clientId,
        resource: grant.resource,
        scopes: grant.scopes,
        refreshTokenHash: grant.refreshTokenHash,
        revokedAt: grant.revokedAt,
        lastUsedAt: grant.lastUsedAt,
        createdAt: grant.createdAt,
      },
      profile: {
        ...grant.profile,
        supabaseId: grant.profile.supabaseId,
      },
      authorizedTeams: orderedTeams,
    }
  }

  async touchGrantLastUsed(grantId: string): Promise<void> {
    await prisma.teamMcpOAuthGrant.update({
      where: { id: grantId },
      data: { lastUsedAt: new Date() },
    })
  }

  async listActiveGrantsByTeam(teamId: string): Promise<TeamMcpOAuthGrantRecord[]> {
    const rows = await prisma.teamMcpOAuthGrant.findMany({
      where: {
        revokedAt: null,
        OR: [{ teamId }, { teamIds: { has: teamId } }],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        teamId: true,
        teamIds: true,
        profileId: true,
        clientId: true,
        resource: true,
        scopes: true,
        refreshTokenHash: true,
        revokedAt: true,
        lastUsedAt: true,
        createdAt: true,
        client: {
          select: { name: true },
        },
        profile: {
          select: {
            fullName: true,
            email: true,
            teamMemberships: {
              where: { teamId },
              select: { role: true, functions: true },
              take: 1,
            },
          },
        },
      },
    })

    return rows.map((row) => ({
      id: row.id,
      teamId: row.teamId,
      teamIds: resolveNormalizedTeamIds(row.teamId, row.teamIds),
      profileId: row.profileId,
      clientId: row.clientId,
      resource: row.resource,
      scopes: row.scopes,
      refreshTokenHash: null,
      revokedAt: row.revokedAt,
      lastUsedAt: row.lastUsedAt,
      createdAt: row.createdAt,
      clientName: row.client.name,
      profileName: row.profile.fullName,
      profileEmail: row.profile.email,
      memberRole: row.profile.teamMemberships[0]?.role ?? null,
      memberFunctions: row.profile.teamMemberships[0]?.functions ?? [],
    }))
  }

  async revokeGrantForTeam(grantId: string, teamId: string): Promise<boolean> {
    const result = await prisma.teamMcpOAuthGrant.updateMany({
      where: {
        id: grantId,
        revokedAt: null,
        OR: [{ teamId }, { teamIds: { has: teamId } }],
      },
      data: {
        revokedAt: new Date(),
        refreshTokenHash: null,
      },
    })

    return result.count > 0
  }

  async findProfileWithTeamsBySupabaseId(supabaseId: string): Promise<{
    id: string
    fullName: string | null
    email: string | null
    teams: Array<{ id: string; name: string; role: string }>
  } | null> {
    const profile = await prisma.profile.findUnique({
      where: { supabaseId },
      select: {
        id: true,
        fullName: true,
        email: true,
        deletedAt: true,
        teamMemberships: {
          where: { team: { deletedAt: null } },
          select: {
            role: true,
            team: {
              select: {
                id: true,
                name: true,
                masterId: true,
              },
            },
          },
        },
      },
    })

    if (!profile || profile.deletedAt) return null

    return {
      id: profile.id,
      fullName: profile.fullName,
      email: profile.email,
      teams: profile.teamMemberships.map((member) => ({
        id: member.team.id,
        name: member.team.name,
        role: member.team.masterId === profile.id ? "master" : member.role,
      })),
    }
  }

  async isProfileMemberOfTeam(supabaseId: string, teamId: string): Promise<string | null> {
    return this.isProfileMemberOfTeams(supabaseId, [teamId])
  }

  async isProfileMemberOfTeams(supabaseId: string, teamIds: string[]): Promise<string | null> {
    const uniqueTeamIds = Array.from(new Set(teamIds.filter(Boolean)))
    if (uniqueTeamIds.length === 0) return null

    const profile = await prisma.profile.findUnique({
      where: { supabaseId },
      select: { id: true, deletedAt: true },
    })
    if (!profile || profile.deletedAt) return null

    const memberships = await prisma.teamMember.findMany({
      where: {
        teamId: { in: uniqueTeamIds },
        profileId: profile.id,
        team: { deletedAt: null },
      },
      select: { teamId: true },
    })

    const memberTeamIds = new Set(memberships.map((m) => m.teamId))
    const hasAll = uniqueTeamIds.every((id) => memberTeamIds.has(id))
    return hasAll ? profile.id : null
  }
}

export const mcpOAuthRepository = new McpOAuthRepository()
