import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { LeadStatus } from "@prisma/client"
import { z } from "zod"
import { leadUseCase } from "@/app/api/useCases/leads/leadUseCaseInstance"
import { handleLeadDeletionOutcome } from "@/app/api/services/leads/leadDeletionAlerts"
import { CreateLeadRequestSchema } from "@/app/api/v1/leads/DTO/requestToCreateLead"
import { UpdateLeadRequestSchema } from "@/app/api/v1/leads/DTO/requestToUpdateLead"
import { invalidateTeamCalendarCache } from "@/lib/cache/invalidation"
import type { McpAccessContext } from "@/lib/mcp/auth/getMcpAccess"
import { AuditLogRepository } from "@/app/api/infra/data/repositories/audit/AuditLogRepository"
import { buildLeadDeletionAuditEntry, getLeadDeletionConfirmationError } from "./leadDeletionAudit"
import {
  loadMcpTeamLead,
  mcpErrorResult,
  mcpTextResult,
  requireMcpLeadWriteAccess,
  requireMcpPermission,
  requireMcpTeam,
} from "./helpers"

const auditLogRepository = new AuditLogRepository()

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
      description:
        "Cria um novo lead no CRM do time autorizado. Se a intenção for agendar reunião depois, peça e informe o e-mail do lead já aqui: o agendamento exige e-mail.",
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
        },
        { origin: { source: "mcp" } }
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

  server.registerTool(
    "studio_update_lead",
    {
      description:
        "Atualiza dados de contato de um lead do time autorizado (nome, e-mail, telefone). Use, por exemplo, para registrar o e-mail do lead antes de agendar uma reunião com studio_schedule_meeting. Informe só os campos que mudam.",
      inputSchema: {
        teamId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do time autorizado (obrigatório quando houver mais de um time autorizado)"),
        leadId: z.string().uuid().describe("UUID do lead"),
        name: z.string().trim().min(2).max(160).optional().describe("Novo nome completo do lead"),
        email: z.string().trim().email().optional().describe("Novo e-mail do lead"),
        phone: z.string().trim().min(10).max(30).optional().describe("Novo telefone/WhatsApp do lead (mínimo 10 dígitos)"),
      },
      annotations: {
        title: "Atualizar contato do lead",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ teamId, leadId, name, email, phone }) => {
      const teamResolved = requireMcpTeam(context, teamId)
      if ("error" in teamResolved) return teamResolved.error
      const { teamAccess } = teamResolved.team

      const denied = requireMcpPermission(context, "leads:write", "write", teamAccess)
      if (denied) return denied

      if (name === undefined && email === undefined && phone === undefined) {
        return mcpErrorResult("Informe ao menos um campo para atualizar: name, email ou phone.")
      }

      const accessDenied = await requireMcpLeadWriteAccess(teamAccess, leadId)
      if (accessDenied) return accessDenied

      const parsed = UpdateLeadRequestSchema.safeParse({ name, email, phone })
      if (!parsed.success) {
        return mcpErrorResult(
          parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")
        )
      }

      const output = await leadUseCase.updateLead(teamAccess.supabaseId, leadId, parsed.data, { source: "mcp" })
      if (!output.isValid) {
        return mcpErrorResult(output.errorMessages.join(" ") || "Não foi possível atualizar o lead.")
      }

      return mcpTextResult({
        message: output.successMessages[0] || "Lead atualizado com sucesso.",
        lead: output.result,
      })
    }
  )

  server.registerTool(
    "studio_delete_lead",
    {
      description:
        "Exclui um lead do time autorizado: ele vai para a lixeira e fica disponível para restauração por 30 dias, depois é apagado de vez. O agendamento continua no lead e o evento no Google Calendar é cancelado quando possível. Exige autorização explícita do usuário: mostre nome e código do lead (studio_get_lead), peça a confirmação e só então chame com confirmLeadCode igual ao código. A exclusão é registrada na auditoria (quem, quando, lead e motivo). Operadores só excluem leads criados por eles. Se o time excedeu o limite de exclusões em sequência, a resposta informa até quando a exclusão está pausada.",
      inputSchema: {
        teamId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do time autorizado (obrigatório quando houver mais de um time autorizado)"),
        leadId: z.string().uuid().describe("UUID do lead a excluir"),
        confirmLeadCode: z
          .string()
          .trim()
          .min(1)
          .describe(
            "Código do lead (leadCode, ex.: T12069R) exatamente como o usuário autorizou. Só preencha depois de mostrar nome e código ao usuário e receber autorização explícita"
          ),
        reason: z.string().trim().max(500).optional().describe("Motivo da exclusão, registrado na auditoria"),
      },
      annotations: {
        title: "Excluir lead",
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ teamId, leadId, confirmLeadCode, reason }) => {
      const teamResolved = requireMcpTeam(context, teamId)
      if ("error" in teamResolved) return teamResolved.error
      const { teamAccess } = teamResolved.team

      const denied = requireMcpPermission(context, "leads:write", "write", teamAccess)
      if (denied) return denied

      // deleteLead não confere time nem função: estas checagens espelham a rota REST de exclusão.
      const accessDenied = await requireMcpLeadWriteAccess(teamAccess, leadId)
      if (accessDenied) return accessDenied

      const lead = await loadMcpTeamLead(teamAccess, leadId)
      if (!lead) return mcpErrorResult("Lead não encontrado no time autorizado.")

      const confirmationError = getLeadDeletionConfirmationError(lead, confirmLeadCode)
      if (confirmationError) return mcpErrorResult(confirmationError)

      const auditBase = {
        lead,
        actorProfileId: teamAccess.profileId,
        teamId: teamAccess.teamId,
        grantId: context.grantId,
        clientId: context.clientId,
        reason,
      }

      // Falha fechada: sem o registro de auditoria gravado, o lead não é excluído.
      try {
        await auditLogRepository.create(buildLeadDeletionAuditEntry({ ...auditBase, outcome: "authorized" }))
      } catch (error) {
        console.error("[MCP][studio_delete_lead] Falha ao gravar auditoria; exclusão abortada:", error)
        return mcpErrorResult("Não foi possível registrar a auditoria da exclusão. O lead não foi excluído.")
      }

      const output = await leadUseCase.deleteLead(teamAccess.supabaseId, leadId, {
        source: "mcp",
        teamId: teamAccess.teamId,
        reason,
      })
      handleLeadDeletionOutcome({ teamId: teamAccess.teamId, result: output.result })
      if (!output.isValid) {
        const failure = output.errorMessages.join(" ") || "Não foi possível excluir o lead."
        await auditLogRepository
          .create(buildLeadDeletionAuditEntry({ ...auditBase, outcome: "failed", error: failure }))
          .catch((error) => console.error("[MCP][studio_delete_lead] Falha ao gravar auditoria da falha:", error))
        return mcpErrorResult(failure)
      }

      invalidateTeamCalendarCache({ teamId: teamAccess.teamId, leadId })
      return mcpTextResult({
        message: output.successMessages[0] || "Lead excluído com sucesso.",
        warnings: output.successMessages.slice(1),
        leadId,
        deleted: true,
        purgeAfter: output.result?.purgeAfter ?? null,
      })
    }
  )
}
