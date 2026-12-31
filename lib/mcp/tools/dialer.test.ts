import { describe, expect, it } from "bun:test"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { IDialerSgsAnalyticsUseCase } from "@/app/api/useCases/dialer/IDialerSgsAnalyticsUseCase"
import type { IDialerSgsUseCase } from "@/app/api/useCases/dialer/IDialerSgsUseCase"
import type { McpAccessContext } from "@/lib/mcp/auth/getMcpAccess"
import { Output } from "@/lib/output"
import { registerDialerTools } from "./dialer"

function createMockServer() {
  const handlers = new Map<string, (args: Record<string, unknown>) => Promise<unknown>>()
  const server = {
    registerTool: (
      name: string,
      _config: unknown,
      handler: (args: Record<string, unknown>) => Promise<unknown>,
    ) => {
      handlers.set(name, handler)
    },
  } as unknown as McpServer
  return { server, handlers }
}

function makeMcpContext(
  role: "operator" | "manager",
  isMaster: boolean,
  scopes: string[] = ["dialer:read"],
): McpAccessContext {
  const teamAccess = {
    supabaseId: "supa-1",
    teamId: "11111111-1111-4111-8111-111111111111",
    profileId: "prof-1",
    profileEmail: "user@studio.test",
    profileName: "Usuário",
    isMaster,
    managerId: "prof-master",
    canCreateAccountUsers: false,
    canManageAccountTeams: role === "manager" || isMaster,
    canTransferAccountLeads: false,
    canViewAllTeams: false,
    userTimezone: "America/Sao_Paulo",
    teamMember: { role, functions: [] },
  }

  return {
    clientId: "client-1",
    scopes,
    roleLevel: isMaster ? "master" : role,
    teamName: "Time Alpha",
    teamAccess,
    authorizedTeams: [{ teamAccess, teamName: "Time Alpha", roleLevel: isMaster ? "master" : role }],
  } as unknown as McpAccessContext
}

const fakeSgs = {
  getOverview: async () => new Output(true, [], [], { totalCalls: 42 }),
  getLive: async () => new Output(true, [], [], { agents: [] }),
  getRadar: async () => new Output(true, [], [], { alerts: [] }),
  listCalls: async () => new Output(true, [], [], { items: [], total: 0, page: 1, pageSize: 20 }),
} as unknown as IDialerSgsUseCase

const fakeAnalytics = {
  getRanking: async () => new Output(true, [], [], { items: [{ agentName: "Corretor Alpha" }] }),
} as unknown as IDialerSgsAnalyticsUseCase

describe("MCP dialer:read tools", () => {
  it("bloqueia operador comum mesmo com scope dialer:read", async () => {
    const { server, handlers } = createMockServer()
    registerDialerTools(server, makeMcpContext("operator", false), {
      sgsUseCase: fakeSgs,
      analyticsUseCase: fakeAnalytics,
    })

    const handler = handlers.get("studio_dialer_overview")!
    const res = (await handler({})) as { isError?: boolean; content: Array<{ text: string }> }
    expect(res.isError).toBe(true)
    expect(res.content[0]?.text).toContain("apenas gestores")
  })

  it("bloqueia quando token não possui scope dialer:read", async () => {
    const { server, handlers } = createMockServer()
    registerDialerTools(server, makeMcpContext("manager", false, ["leads:read"]), {
      sgsUseCase: fakeSgs,
      analyticsUseCase: fakeAnalytics,
    })

    const handler = handlers.get("studio_dialer_live")!
    const res = (await handler({})) as { isError?: boolean }
    expect(res.isError).toBe(true)
  })

  it("permite manager/master consultar as 5 tools da discadora", async () => {
    const { server, handlers } = createMockServer()
    registerDialerTools(server, makeMcpContext("manager", false, ["dialer:read"]), {
      sgsUseCase: fakeSgs,
      analyticsUseCase: fakeAnalytics,
    })

    expect(handlers.size).toBe(5)
    const overviewRes = (await handlers.get("studio_dialer_overview")!({})) as {
      isError?: boolean
      content: Array<{ text: string }>
    }
    expect(overviewRes.isError).toBeUndefined()
    expect(overviewRes.content[0]?.text).toContain('"totalCalls": 42')

    const rankingRes = (await handlers.get("studio_dialer_ranking")!({})) as {
      isError?: boolean
      content: Array<{ text: string }>
    }
    expect(rankingRes.isError).toBeUndefined()
    expect(rankingRes.content[0]?.text).toContain("Corretor Alpha")
  })
})
