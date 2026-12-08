import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { LeadStatus } from "@prisma/client"
import { z } from "zod"
import { leadUseCase } from "@/app/api/useCases/leads/leadUseCaseInstance"
import { CreateLeadRequestSchema } from "@/app/api/v1/leads/DTO/requestToCreateLead"
import type { McpAccessContext } from "@/lib/mcp/auth/getMcpAccess"
import { mcpErrorResult, mcpTextResult, requireMcpPermission, requireMcpTeam } from "./helpers"

const LEAD_STATUS_VALUES = [
  "new_opportunity",
  "scheduled",
  "no_show",
  "pricingRequest",
  "future_sale",
  "offerNegotiation",
  "pending_documents",
  "offerSubmission",
  "dps_agreement",
  "invoicePayment",
  "disqualified",
  "opportunityLost",
  "operator_denied",
  "contract_finalized",
] as const

export function registerCrmTools(server: McpServer, context: McpAccessContext) {
  server.registerTool(
    "studio_list_leads",
    {
      description:
        "Lista leads do time autorizado com filtros opcionais por status, busca textual ou responsável, respeitando o nível de acesso (master, manager ou operator).",
      inputSchema: {
        teamId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do time autorizado (obrigatório quando houver mais de um time autorizado)"),
        status: z.enum(LEAD_STATUS_VALUES).optional().describe("Filtrar por status do funil"),
        search: z.string().trim().max(120).optional().describe("Busca por nome, e-mail, telefone ou código"),
        assignedTo: z.string().uuid().optional().describe("UUID do responsável pelo lead"),
        limit: z.number().int().min(1).max(100).default(25).describe("Máximo de itens retornados (padrão 25)"),
        offset: z.number().int().min(0).default(0).describe("Deslocamento para paginação"),
      },
      annotations: {
        title: "Listar leads do time",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ teamId, status, search, assignedTo, limit, offset }) => {
      const teamResolved = requireMcpTeam(context, teamId)
      if ("error" in teamResolved) return teamResolved.error
      const { teamAccess } = teamResolved.team

      const denied = requireMcpPermission(context, "leads:read", "read", teamAccess)
      if (denied) return denied

      const output = await leadUseCase.getAllLeadsByUserRoleWithCtx(teamAccess, {
        status: status as LeadStatus | undefined,
        search,
        assignedTo,
      })

      if (!output.isValid) {
        return mcpErrorResult(output.errorMessages.join(" ") || "Não foi possível listar os leads.")
      }

      const rawResult = output.result as { leads?: unknown[]; total?: number } | unknown[]
      const allLeads = Array.isArray(rawResult)
        ? rawResult
        : Array.isArray(rawResult?.leads)
          ? rawResult.leads
          : []

      const sliced = allLeads.slice(offset, offset + limit)
      return mcpTextResult({
        total: allLeads.length,
        limit,
        offset,
        leads: sliced,
      })
    }
  )

  server.registerTool(
    "studio_get_lead",
    {
      description:
        "Consulta os detalhes e o status atual de um lead específico do time autorizado pelo seu UUID.",
      inputSchema: {
        teamId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do time autorizado (obrigatório quando houver mais de um time autorizado)"),
        leadId: z.string().uuid().describe("UUID do lead"),
      },
      annotations: {
        title: "Consultar status e detalhes do lead",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ teamId, leadId }) => {
      const teamResolved = requireMcpTeam(context, teamId)
      if ("error" in teamResolved) return teamResolved.error
      const { teamAccess } = teamResolved.team

      const denied = requireMcpPermission(context, "leads:read", "read", teamAccess)
      if (denied) return denied

      const output = await leadUseCase.getLeadById(
        teamAccess.supabaseId,
        leadId,
        teamAccess.profileId
      )

      if (!output.isValid || !output.result) {
        return mcpErrorResult("Lead não encontrado no time autorizado.")
      }

      const lead = output.result as { teamId?: string | null; status?: string }
      if (lead.teamId && lead.teamId !== teamAccess.teamId) {
        return mcpErrorResult("Lead não encontrado no time autorizado.")
      }

      return mcpTextResult({ lead })
    }
  )

  server.registerTool(
    "studio_create_lead",
    {
      description: "Cria um novo lead no CRM do time autorizado.",
      inputSchema: {
        teamId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do time autorizado (obrigatório quando houver mais de um time autorizado)"),
        name: z.string().trim().min(2).max(160).describe("Nome completo do lead"),
        email: z.string().trim().email().optional().describe("E-mail do lead"),
        phone: z.string().trim().min(8).max(30).optional().describe("Telefone/WhatsApp do lead"),
        cnpj: z.string().trim().max(20).optional().describe("CNPJ (se PME/empresarial)"),
        age: z.string().trim().max(20).optional().describe("Idade ou faixa etária"),
        currentHealthPlan: z.string().trim().max(120).optional().describe("Plano de saúde atual"),
        currentValue: z.number().nonnegative().optional().describe("Valor atual pago"),
        referenceHospital: z.string().trim().max(160).optional().describe("Hospital de preferência"),
        notes: z.string().trim().max(2000).optional().describe("Observações iniciais"),
        assignedTo: z.string().uuid().optional().describe("UUID do operador responsável"),
      },
      annotations: {
        title: "Criar lead no CRM",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) => {
      const teamResolved = requireMcpTeam(context, input.teamId)
      if ("error" in teamResolved) return teamResolved.error
      const { teamAccess, roleLevel } = teamResolved.team

      const denied = requireMcpPermission(context, "leads:write", "write", teamAccess)
      if (denied) return denied

      const parsedLead = CreateLeadRequestSchema.safeParse({
        name: input.name,
        email: input.email,
        phone: input.phone,
        cnpj: input.cnpj,
        age: input.age,
        currentHealthPlan: input.currentHealthPlan,
        currentValue: input.currentValue,
        referenceHospital: input.referenceHospital,
        notes: input.notes,
        assignedTo:
          roleLevel === "operator"
            ? teamAccess.profileId
            : input.assignedTo,
      })

      if (!parsedLead.success) {
        return mcpErrorResult(
          parsedLead.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")
        )
      }

      const output = await leadUseCase.createLead(
        teamAccess.supabaseId,
        parsedLead.data,
        teamAccess.teamId,
        {
          body: "Lead criado via Corretor Studio MCP",
          authorAsStudio: true,
        }
      )

      if (!output.isValid) {
        return mcpErrorResult(output.errorMessages.join(" ") || "Não foi possível criar o lead.")
      }

      return mcpTextResult({
        message: output.successMessages[0] || "Lead criado com sucesso.",
        lead: output.result,
      })
    }
  )
}
