import { beforeEach, describe, expect, it, mock } from "bun:test"
import { signMcpAccessToken } from "./jwt"

const findAccessContextMock = mock(async () => null as unknown)
const touchGrantLastUsedMock = mock(async () => undefined)
const resolveDecisionMock = mock(
  async (): Promise<{
    isValid: boolean
    errorMessages: string[]
    result: { state: "full" | "read_only" | "restricted"; reason: string | null }
  }> => ({
    isValid: true,
    errorMessages: [],
    result: {
      state: "full",
      reason: null,
    },
  })
)

mock.module("@/app/api/infra/data/repositories/mcpOAuth/McpOAuthRepository", () => ({
  mcpOAuthRepository: {
    findAccessContext: findAccessContextMock,
    touchGrantLastUsed: touchGrantLastUsedMock,
  },
}))

mock.module("@/app/api/useCases/accountAccessDecision/AccountAccessDecisionUseCase", () => ({
  accountAccessDecisionUseCase: {
    execute: resolveDecisionMock,
  },
}))

const { checkMcpToolPermission, getMcpAccess, resolveMcpTeamContext } = await import("./getMcpAccess")

describe("lib/mcp/auth/getMcpAccess", () => {
  beforeEach(() => {
    process.env.MCP_OAUTH_JWT_SECRET = "test-mcp-oauth-jwt-secret-min-32-chars"
    process.env.MCP_OAUTH_ISSUER = "http://localhost:3000"
    findAccessContextMock.mockReset()
    touchGrantLastUsedMock.mockReset()
    touchGrantLastUsedMock.mockResolvedValue(undefined)
    resolveDecisionMock.mockReset()
  })

  it("returns 401 when bearer token is missing", async () => {
    const res = await getMcpAccess(null)
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.status).toBe(401)
  })

  it("returns 401 when grant is revoked or missing", async () => {
    findAccessContextMock.mockResolvedValueOnce(null)
    const token = await signMcpAccessToken({
      sub: "profile-1",
      team_id: "team-1",
      client_id: "client-1",
      scope: "leads:read",
      grant_id: "grant-1",
    })

    const res = await getMcpAccess(token)
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.status).toBe(401)
  })

  it("returns 403 when account subscription is inactive", async () => {
    findAccessContextMock.mockResolvedValueOnce({
      grant: {
        id: "grant-1",
        teamId: "team-1",
        profileId: "profile-1",
        clientId: "client-1",
        scopes: ["leads:read"],
        refreshTokenHash: null,
        revokedAt: null,
        lastUsedAt: null,
        createdAt: new Date(),
      },
      profile: {
        id: "profile-1",
        supabaseId: "supa-1",
        email: "user@test.com",
        fullName: "Usuário Teste",
        isMaster: false,
        managerId: "master-1",
        timezone: "America/Sao_Paulo",
        deletedAt: null,
      },
      team: {
        id: "team-1",
        name: "Time Alfa",
        masterId: "master-1",
        deletedAt: null,
      },
      teamMember: {
        role: "operator",
        functions: [],
        canCreateAccountUsers: false,
        canManageAccountTeams: false,
        canTransferAccountLeads: false,
        canViewAllTeams: false,
      },
    })
    resolveDecisionMock.mockResolvedValueOnce({
      isValid: true,
      errorMessages: [],
      result: {
        state: "restricted",
        reason: "Assinatura suspensa.",
      },
    })

    const token = await signMcpAccessToken({
      sub: "profile-1",
      team_id: "team-1",
      client_id: "client-1",
      scope: "leads:read",
      grant_id: "grant-1",
    })

    const res = await getMcpAccess(token)
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.status).toBe(403)
  })

  it("resolves roleLevel by UserRole and blocks write when account is read_only", async () => {
    findAccessContextMock.mockResolvedValueOnce({
      grant: {
        id: "grant-1",
        teamId: "team-1",
        profileId: "profile-1",
        clientId: "client-1",
        scopes: ["leads:read", "leads:write"],
        refreshTokenHash: null,
        revokedAt: null,
        lastUsedAt: null,
        createdAt: new Date(),
      },
      profile: {
        id: "profile-1",
        supabaseId: "supa-1",
        email: "op@test.com",
        fullName: "Operador",
        isMaster: false,
        managerId: "master-1",
        timezone: "America/Sao_Paulo",
        deletedAt: null,
      },
      team: {
        id: "team-1",
        name: "Time Alfa",
        masterId: "master-1",
        deletedAt: null,
      },
      teamMember: {
        role: "operator",
        functions: ["CLOSER"],
        canCreateAccountUsers: false,
        canManageAccountTeams: false,
        canTransferAccountLeads: false,
        canViewAllTeams: false,
      },
    })
    resolveDecisionMock.mockResolvedValueOnce({
      isValid: true,
      errorMessages: [],
      result: {
        state: "read_only",
        reason: null,
      },
    })

    const token = await signMcpAccessToken({
      sub: "profile-1",
      team_id: "team-1",
      client_id: "client-1",
      scope: "leads:read leads:write",
      grant_id: "grant-1",
    })

    const res = await getMcpAccess(token)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.context.roleLevel).toBe("operator")
      expect(checkMcpToolPermission(res.context, "leads:read", "read").allowed).toBe(true)
      expect(checkMcpToolPermission(res.context, "leads:write", "write").allowed).toBe(false)
      expect(checkMcpToolPermission(res.context, "meetings:read", "read").allowed).toBe(false)
    }
  })

  it("instructs agent to ask user for teamId when multiple teams are authorized and teamId is omitted", () => {
    const context = {
      teamAccess: { teamId: "team-1" } as never,
      teamName: "Time Alfa",
      roleLevel: "master" as const,
      authorizedTeams: [
        { teamAccess: { teamId: "team-1" } as never, teamName: "Time Alfa", roleLevel: "master" as const },
        { teamAccess: { teamId: "team-2" } as never, teamName: "Time Beta", roleLevel: "manager" as const },
      ],
      grantId: "grant-1",
      clientId: "client-1",
      scopes: ["leads:read"],
    }

    const missingTeam = resolveMcpTeamContext(context)
    expect(missingTeam.ok).toBe(false)
    if (!missingTeam.ok) {
      expect(missingTeam.message).toContain("Pergunte ao usuário")
      expect(missingTeam.message).toContain("Time Alfa (team-1)")
      expect(missingTeam.message).toContain("Time Beta (team-2)")
    }

    const selectedTeam = resolveMcpTeamContext(context, "team-2")
    expect(selectedTeam.ok).toBe(true)
    if (selectedTeam.ok) {
      expect(selectedTeam.team.teamName).toBe("Time Beta")
    }
  })
})
