import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import type { IDialerSgsAnalyticsUseCase } from "@/app/api/useCases/dialer/IDialerSgsAnalyticsUseCase"
import type { IDialerSgsUseCase } from "@/app/api/useCases/dialer/IDialerSgsUseCase"
import {
  checkMcpToolPermission,
  resolveMcpTeamContext,
  type McpAccessContext,
  type McpAuthorizedTeamContext,
} from "@/lib/mcp/auth/getMcpAccess"
import type { Output } from "@/lib/output"

export interface DialerMcpToolDeps {
  readonly sgsUseCase?: IDialerSgsUseCase
  readonly analyticsUseCase?: IDialerSgsAnalyticsUseCase
}

function mcpTextResult(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
  }
}

function mcpErrorResult(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true,
  }
}

type DialerAuthResult =
  | { readonly ok: true; readonly team: McpAuthorizedTeamContext }
  | { readonly ok: false; readonly error: ReturnType<typeof mcpErrorResult> }

function authorizeDialerManager(context: McpAccessContext, teamId?: string): DialerAuthResult {
  const teamResolution = resolveMcpTeamContext(context, teamId)
  if (!teamResolution.ok) {
    return { ok: false, error: mcpErrorResult(teamResolution.message) }
  }

  const { team } = teamResolution
  const perm = checkMcpToolPermission(context, "dialer:read", "read", team.teamAccess)
  if (!perm.allowed) {
    return { ok: false, error: mcpErrorResult(perm.message) }
  }

  const isManagerOrMaster =
    team.teamAccess.isMaster ||
    team.teamAccess.teamMember.role === "manager" ||
    team.teamAccess.teamMember.role === "backoffice"

  if (!isManagerOrMaster) {
    return {
      ok: false,
      error: mcpErrorResult(
        "Acesso negado: apenas gestores ou o master do time podem consultar dados gerenciais da discadora via MCP.",
      ),
    }
  }

  return { ok: true, team }
}

function mapOutputToMcp(output: Output) {
  if (!output.isValid) {
    return mcpErrorResult(output.errorMessages[0] ?? "Não foi possível consultar a discadora.")
  }
  return mcpTextResult(output.result)
}

export function registerDialerTools(
  server: McpServer,
  context: McpAccessContext,
  deps: DialerMcpToolDeps = {},
) {
  const getSgs = async (): Promise<IDialerSgsUseCase> => {
    if (deps.sgsUseCase) return deps.sgsUseCase
    const mod = await import("@/app/api/useCases/dialer/DialerSgsUseCase")
    return mod.dialerSgsUseCase
  }

  const getAnalytics = async (): Promise<IDialerSgsAnalyticsUseCase> => {
    if (deps.analyticsUseCase) return deps.analyticsUseCase
    const mod = await import("@/app/api/useCases/dialer/DialerSgsAnalyticsUseCase")
    return mod.dialerSgsAnalyticsUseCase
  }

  server.registerTool(
    "studio_dialer_overview",
    {
      description:
        "Consulta os KPIs da discadora do time (ligações, conexões, DMC, conversões, TMA médio e qualificações). Exclusivo para manager/master.",
      inputSchema: {
        teamId: z.string().uuid().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
      },
      annotations: {
        title: "Visão geral da discadora",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ teamId, from, to }) => {
      const auth = authorizeDialerManager(context, teamId)
      if (!auth.ok) return auth.error
      const sgs = await getSgs()
      const output = await sgs.getOverview(auth.team.teamAccess, { from, to })
      return mapOutputToMcp(output)
    },
  )

  server.registerTool(
    "studio_dialer_live",
    {
      description:
        "Lista o estado em tempo real dos operadores da discadora do time (disponível, em ligação, TPA, pausa, manual ou offline). Exclusivo para manager/master.",
      inputSchema: {
        teamId: z.string().uuid().optional(),
      },
      annotations: {
        title: "Monitoramento ao vivo da discadora",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ teamId }) => {
      const auth = authorizeDialerManager(context, teamId)
      if (!auth.ok) return auth.error
      const sgs = await getSgs()
      const output = await sgs.getLive(auth.team.teamAccess)
      return mapOutputToMcp(output)
    },
  )

  server.registerTool(
    "studio_dialer_radar",
    {
      description:
        "Executa as 15 regras determinísticas do Radar operacional da discadora para o time e lista desvios críticos ou de atenção. Exclusivo para manager/master.",
      inputSchema: {
        teamId: z.string().uuid().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
      },
      annotations: {
        title: "Radar operacional da discadora",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ teamId, from, to }) => {
      const auth = authorizeDialerManager(context, teamId)
      if (!auth.ok) return auth.error
      const sgs = await getSgs()
      const output = await sgs.getRadar(auth.team.teamAccess, { from, to })
      return mapOutputToMcp(output)
    },
  )

  server.registerTool(
    "studio_dialer_ranking",
    {
      description:
        "Consulta o ranking de operadores da discadora do time por conversões, DMC e taxa de conexão. Exclusivo para manager/master.",
      inputSchema: {
        teamId: z.string().uuid().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
      },
      annotations: {
        title: "Ranking da discadora",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ teamId, from, to }) => {
      const auth = authorizeDialerManager(context, teamId)
      if (!auth.ok) return auth.error
      const analytics = await getAnalytics()
      const output = await analytics.getRanking(auth.team.teamAccess, { from, to })
      return mapOutputToMcp(output)
    },
  )

  server.registerTool(
    "studio_dialer_calls",
    {
      description:
        "Lista o histórico de ligações registradas da discadora do time com filtro de busca e paginação. Exclusivo para manager/master.",
      inputSchema: {
        teamId: z.string().uuid().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        search: z.string().max(120).optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(50).default(20),
      },
      annotations: {
        title: "Histórico de ligações da discadora",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ teamId, from, to, search, page, pageSize }) => {
      const auth = authorizeDialerManager(context, teamId)
      if (!auth.ok) return auth.error
      const sgs = await getSgs()
      const output = await sgs.listCalls(auth.team.teamAccess, {
        from,
        to,
        search,
        page,
        pageSize,
      })
      return mapOutputToMcp(output)
    },
  )
}
