import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import { publicLeadFormUseCase } from "@/app/api/useCases/integrations/PublicLeadFormUseCase"
import { leadScheduleUseCase } from "@/app/api/useCases/leads/LeadScheduleUseCase"
import { leadUseCase } from "@/app/api/useCases/leads/leadUseCaseInstance"
import { invalidateTeamCalendarCache } from "@/lib/cache/invalidation"
import type { McpAccessContext } from "@/lib/mcp/auth/getMcpAccess"
import { loadMcpTeamLead, mcpErrorResult, mcpTextResult, requireMcpPermission, requireMcpTeam } from "./helpers"
import { getScheduleMeetingBlocker, getUpdateMeetingBlocker } from "./scheduleGuards"

export function registerCalendarTools(server: McpServer, context: McpAccessContext) {
  server.registerTool(
    "studio_list_available_slots",
    {
      description:
        "Lista os horários disponíveis na agenda de um closer (ou do usuário atual) para uma data específica (YYYY-MM-DD) no time autorizado.",
      inputSchema: {
        teamId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do time autorizado (obrigatório quando houver mais de um time autorizado)"),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD")
          .describe("Data desejada no formato YYYY-MM-DD"),
        closerId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do closer (opcional; padrão usa o próprio usuário)"),
      },
      annotations: {
        title: "Consultar horários disponíveis",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ teamId, date, closerId }) => {
      const teamResolved = requireMcpTeam(context, teamId)
      if ("error" in teamResolved) return teamResolved.error
      const { teamAccess } = teamResolved.team

      const denied = requireMcpPermission(context, "meetings:read", "read", teamAccess)
      if (denied) return denied

      const targetCloserId = closerId ?? teamAccess.profileId
      const output = await publicLeadFormUseCase.getCloserAvailability(
        teamAccess.teamId,
        targetCloserId,
        date
      )

      if (!output.isValid) {
        return mcpErrorResult(
          output.errorMessages.join(" ") || "Não foi possível consultar a disponibilidade."
        )
      }

      return mcpTextResult(output.result)
    }
  )

  server.registerTool(
    "studio_list_meetings",
    {
      description:
        "Lista os agendamentos de leads do time autorizado em um intervalo de datas ISO.",
      inputSchema: {
        teamId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do time autorizado (obrigatório quando houver mais de um time autorizado)"),
        dateFrom: z.string().datetime().describe("Início do período em ISO-8601"),
        dateTo: z.string().datetime().describe("Fim do período em ISO-8601"),
      },
      annotations: {
        title: "Listar agendamentos do time",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ teamId, dateFrom, dateTo }) => {
      const teamResolved = requireMcpTeam(context, teamId)
      if ("error" in teamResolved) return teamResolved.error
      const { teamAccess } = teamResolved.team

      const denied = requireMcpPermission(context, "meetings:read", "read", teamAccess)
      if (denied) return denied

      const start = new Date(dateFrom)
      const end = new Date(dateTo)
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        return mcpErrorResult("Informe dateFrom e dateTo válidos em ISO-8601.")
      }

      const output = await leadUseCase.getAllLeadsByUserRoleWithCtx(teamAccess, {
        calendarWindowStart: start,
        calendarWindowEnd: end,
      })

      if (!output.isValid) {
        return mcpErrorResult(
          output.errorMessages.join(" ") || "Não foi possível listar os agendamentos."
        )
      }

      const rawResult = output.result as { leads?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>
      const leads = Array.isArray(rawResult)
        ? rawResult
        : Array.isArray(rawResult?.leads)
          ? rawResult.leads
          : []

      const meetings = leads
        .filter((item) => Boolean(item.meetingDate))
        .map((item) => ({
          leadId: item.id,
          leadCode: item.leadCode,
          leadName: item.name,
          status: item.status,
          meetingDate: item.meetingDate,
          meetingTitle: item.meetingTitle,
          meetingLink: item.meetingLink,
          meetingType: item.meetingType,
          closerId: item.closerId,
        }))

      return mcpTextResult({ total: meetings.length, meetings })
    }
  )

  server.registerTool(
    "studio_schedule_meeting",
    {
      description:
        "Agenda uma reunião para um lead do time autorizado. Pré-requisitos: (1) o lead PRECISA ter e-mail — se não tiver, peça o e-mail ao usuário e atualize o lead com studio_update_lead antes; (2) closerId é obrigatório quando o lead ainda não tem closer (os UUIDs vêm em perCloser de studio_list_available_slots; confira o horário nessa tool antes). Para mudar uma reunião já existente use studio_update_meeting.",
      inputSchema: {
        teamId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do time autorizado (obrigatório quando houver mais de um time autorizado)"),
        leadId: z.string().uuid().describe("UUID do lead"),
        date: z.string().datetime().describe("Data/hora da reunião em ISO-8601"),
        closerId: z
          .string()
          .uuid()
          .optional()
          .describe(
            "UUID do closer. Obrigatório quando o lead ainda não tem closer; se omitido, usa o closer atual do lead"
          ),
        meetingTitle: z.string().trim().max(180).optional().describe("Título da reunião"),
        notes: z.string().trim().max(2000).optional().describe("Observações da reunião"),
        meetingLink: z.string().trim().url().optional().describe("Link externo da reunião"),
        meetingType: z.enum(["online", "call", "whatsapp"]).optional().describe("Tipo de reunião"),
        extraGuests: z.array(z.string().email()).max(10).optional().describe("E-mails extras"),
        transitionStatusToScheduled: z.boolean().optional().describe("Mover lead para agendado"),
      },
      annotations: {
        title: "Agendar reunião para lead",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) => {
      const teamResolved = requireMcpTeam(context, input.teamId)
      if ("error" in teamResolved) return teamResolved.error
      const { teamAccess } = teamResolved.team

      const denied = requireMcpPermission(context, "meetings:write", "write", teamAccess)
      if (denied) return denied

      const lead = await loadMcpTeamLead(teamAccess, input.leadId)
      if (!lead) return mcpErrorResult("Lead não encontrado no time autorizado.")

      const blocker = getScheduleMeetingBlocker(lead, input)
      if (blocker) return mcpErrorResult(blocker)

      const output = await leadScheduleUseCase.execute({
        leadId: input.leadId,
        access: {
          teamId: teamAccess.teamId,
          profileId: teamAccess.profileId,
        },
        date: input.date,
        closerId: input.closerId,
        meetingTitle: input.meetingTitle,
        notes: input.notes,
        meetingLink: input.meetingLink,
        meetingType: input.meetingType,
        extraGuests: input.extraGuests,
        transitionStatusToScheduled: input.transitionStatusToScheduled,
      })

      if (!output.isValid) {
        return mcpErrorResult(output.errorMessages.join(" ") || "Não foi possível agendar a reunião.")
      }

      invalidateTeamCalendarCache({ teamId: teamAccess.teamId, leadId: input.leadId })
      return mcpTextResult({
        message: output.successMessages[0] || "Reunião agendada com sucesso.",
        schedule: output.result,
      })
    }
  )

  server.registerTool(
    "studio_update_meeting",
    {
      description:
        "Atualiza ou reagenda uma reunião JÁ EXISTENTE de um lead do time autorizado (data, título, notas, link, tipo, closer, convidados). Informe só o que mudou. Se o lead não tiver agendamento, use studio_schedule_meeting.",
      inputSchema: {
        teamId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do time autorizado (obrigatório quando houver mais de um time autorizado)"),
        leadId: z.string().uuid().describe("UUID do lead"),
        date: z.string().datetime().optional().describe("Nova data/hora em ISO-8601"),
        closerId: z.string().uuid().optional().describe("Novo closer (UUID)"),
        meetingTitle: z.string().trim().max(180).optional().describe("Novo título"),
        notes: z.string().trim().max(2000).optional().describe("Novas observações"),
        meetingLink: z.string().trim().url().optional().describe("Novo link"),
        meetingType: z.enum(["online", "call", "whatsapp"]).optional().describe("Novo tipo"),
        extraGuests: z.array(z.string().email()).max(10).optional().describe("Convidados extras"),
      },
      annotations: {
        title: "Atualizar agendamento",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (input) => {
      const teamResolved = requireMcpTeam(context, input.teamId)
      if ("error" in teamResolved) return teamResolved.error
      const { teamAccess } = teamResolved.team

      const denied = requireMcpPermission(context, "meetings:write", "write", teamAccess)
      if (denied) return denied

      const existing = await leadScheduleUseCase.get(input.leadId, {
        teamId: teamAccess.teamId,
        profileId: teamAccess.profileId,
      })
      if (!existing.isValid) {
        return mcpErrorResult(existing.errorMessages.join(" ") || "Lead não encontrado no time autorizado.")
      }
      const blocker = getUpdateMeetingBlocker(existing.result)
      if (blocker) return mcpErrorResult(blocker)

      const output = await leadScheduleUseCase.execute({
        leadId: input.leadId,
        access: {
          teamId: teamAccess.teamId,
          profileId: teamAccess.profileId,
        },
        date: input.date,
        closerId: input.closerId,
        meetingTitle: input.meetingTitle,
        notes: input.notes,
        meetingLink: input.meetingLink,
        meetingType: input.meetingType,
        extraGuests: input.extraGuests,
      })

      if (!output.isValid) {
        return mcpErrorResult(output.errorMessages.join(" ") || "Não foi possível atualizar a reunião.")
      }

      invalidateTeamCalendarCache({ teamId: teamAccess.teamId, leadId: input.leadId })
      // Não repassa successMessages[0]: o serviço diz "criado" quando não há evento no Google.
      return mcpTextResult({
        message: "Agendamento atualizado com sucesso.",
        warnings: output.successMessages.slice(1),
        schedule: output.result,
      })
    }
  )

  server.registerTool(
    "studio_cancel_meeting",
    {
      description: "Cancela o agendamento ativo de um lead do time autorizado.",
      inputSchema: {
        teamId: z
          .string()
          .uuid()
          .optional()
          .describe("UUID do time autorizado (obrigatório quando houver mais de um time autorizado)"),
        leadId: z.string().uuid().describe("UUID do lead"),
      },
      annotations: {
        title: "Cancelar agendamento",
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ teamId, leadId }) => {
      const teamResolved = requireMcpTeam(context, teamId)
      if ("error" in teamResolved) return teamResolved.error
      const { teamAccess } = teamResolved.team

      const denied = requireMcpPermission(context, "meetings:write", "write", teamAccess)
      if (denied) return denied

      const output = await leadScheduleUseCase.cancel(leadId, {
        teamId: teamAccess.teamId,
        profileId: teamAccess.profileId,
      })

      if (!output.isValid) {
        return mcpErrorResult(output.errorMessages.join(" ") || "Não foi possível cancelar a reunião.")
      }

      return mcpTextResult(output.result)
    }
  )
}
