import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import { PlanSimulatorUseCase } from "@/app/api/useCases/planSimulator/PlanSimulatorUseCase"
import type { McpAccessContext } from "@/lib/mcp/auth/getMcpAccess"
import { AGE_BANDS, EMPTY_FILTERS } from "@/lib/planSimulator/planSimulator"
import { mcpErrorResult, mcpTextResult, requireMcpPermission } from "./helpers"

const simulatorUseCase = new PlanSimulatorUseCase()

export function registerSimulatorTools(server: McpServer, context: McpAccessContext) {
  server.registerTool(
    "studio_simulate_plans",
    {
      description:
        "Simula planos de saúde no catálogo do Corretor Studio por UF e quantidade de vidas nas 10 faixas etárias (00-18, 19-23, 24-28, 29-33, 34-38, 39-43, 44-48, 49-53, 54-58, 59-199).",
      inputSchema: {
        uf: z.string().trim().length(2).describe("Sigla do estado (ex.: SP, RJ, MG)"),
        lives: z
          .array(z.number().int().min(0))
          .length(AGE_BANDS.length)
          .describe(`Vetor de 10 inteiros alinhado às faixas: ${AGE_BANDS.join(", ")}`),
        acomodacoes: z.array(z.string()).optional().describe("Filtro opcional de acomodação"),
        coparticipacoes: z.array(z.string()).optional().describe("Filtro opcional de coparticipação"),
        contratacoes: z.array(z.string()).optional().describe("Filtro opcional de contratação"),
        hospitalIds: z.array(z.number().int()).optional().describe("IDs de hospitais obrigatórios"),
        mei: z.boolean().optional().describe("Filtrar apenas planos que aceitam MEI"),
        valorMin: z.number().nonnegative().nullable().optional().describe("Valor total mínimo"),
        valorMax: z.number().nonnegative().nullable().optional().describe("Valor total máximo"),
        limit: z.number().int().min(1).max(50).default(20).describe("Máximo de planos retornados"),
      },
      annotations: {
        title: "Simular planos de saúde",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (input) => {
      const denied = requireMcpPermission(context, "simulator:read", "read")
      if (denied) return denied

      const request = {
        uf: input.uf.toUpperCase(),
        lives: input.lives,
        filters: {
          ...EMPTY_FILTERS,
          acomodacoes: input.acomodacoes ?? [],
          coparticipacoes: input.coparticipacoes ?? [],
          contratacoes: input.contratacoes ?? [],
          hospitalIds: input.hospitalIds ?? [],
          mei: input.mei ?? false,
          valorMin: input.valorMin ?? null,
          valorMax: input.valorMax ?? null,
        },
      }
      const output = await simulatorUseCase.simulate(request)

      if (!output.isValid || !output.result) {
        return mcpErrorResult(output.errorMessages.join(" ") || "Não foi possível simular os planos.")
      }

      const data = output.result as {
        rows: unknown[]
        totalVidas: number
        ocultosPorVidas: number
        ocultosPorValor: number
        facets: unknown
      }

      // Sem planos: pedido inválido vira erro; pedido válido ganha a explicação em `mensagem`.
      let mensagem: string | undefined
      if (data.rows.length === 0) {
        const diagnosis = await simulatorUseCase.diagnoseEmpty(request, data)
        if (diagnosis.invalid) return mcpErrorResult(diagnosis.message)
        mensagem = diagnosis.message
      }

      return mcpTextResult({
        totalPlanos: data.rows.length,
        totalVidas: data.totalVidas,
        ocultosPorVidas: data.ocultosPorVidas,
        ocultosPorValor: data.ocultosPorValor,
        ...(mensagem ? { mensagem } : {}),
        planos: data.rows.slice(0, input.limit),
        facets: data.facets,
      })
    }
  )

  server.registerTool(
    "studio_search_plan_providers",
    {
      description: "Busca hospitais e laboratórios credenciados no catálogo do simulador de planos.",
      inputSchema: {
        query: z.string().trim().min(2).max(100).describe("Nome do hospital ou laboratório"),
        uf: z.string().trim().length(2).optional().describe("Filtro opcional por UF"),
      },
      annotations: {
        title: "Buscar rede credenciada do simulador",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ query, uf }) => {
      const denied = requireMcpPermission(context, "simulator:read", "read")
      if (denied) return denied

      const output = await simulatorUseCase.searchProviders(query, uf ? uf.toUpperCase() : null)
      if (!output.isValid) {
        return mcpErrorResult(output.errorMessages.join(" ") || "Erro ao buscar credenciados.")
      }

      return mcpTextResult({ providers: output.result })
    }
  )

  server.registerTool(
    "studio_get_plan_table_detail",
    {
      description: "Consulta as regras comerciais e rede credenciada de uma tabela de plano pela chave.",
      inputSchema: {
        chave: z.string().trim().min(1).describe("Chave única da tabela de plano"),
      },
      annotations: {
        title: "Consultar detalhe da tabela de plano",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ chave }) => {
      const denied = requireMcpPermission(context, "simulator:read", "read")
      if (denied) return denied

      const output = await simulatorUseCase.tableDetail(chave)
      if (!output.isValid) {
        return mcpErrorResult(output.errorMessages.join(" ") || "Tabela não encontrada.")
      }

      return mcpTextResult({ detail: output.result })
    }
  )
}
