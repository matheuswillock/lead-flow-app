import { leadUseCase } from "@/app/api/useCases/leads/leadUseCaseInstance"
import { authorizeLeadAccessUseCase } from "@/app/api/useCases/leads/AuthorizeLeadAccessUseCase"
import { hasLeadActivityAccess, type TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { McpAccessContext, McpAuthorizedTeamContext } from "@/lib/mcp/auth/getMcpAccess"
import { checkMcpToolPermission, resolveMcpTeamContext } from "@/lib/mcp/auth/getMcpAccess"
import type { McpScope } from "@/lib/mcp/scopes"

export function mcpTextResult(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
  }
}

export function mcpErrorResult(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true,
  }
}

export function requireMcpPermission(
  context: McpAccessContext,
  scope: McpScope,
  kind: "read" | "write",
  teamAccessOverride?: TeamAccess
) {
  const check = checkMcpToolPermission(context, scope, kind, teamAccessOverride)
  if (!check.allowed) {
    return mcpErrorResult(check.message)
  }
  return null
}

/** Carrega o lead garantindo que ele pertence ao time autorizado (nunca vaza lead de outro time). */
export async function loadMcpTeamLead(teamAccess: TeamAccess, leadId: string) {
  const output = await leadUseCase.getLeadById(teamAccess.supabaseId, leadId, teamAccess.profileId)
  const lead = output.isValid ? (output.result as McpTeamLead | null) : null
  if (!lead || lead.teamId !== teamAccess.teamId) return null
  return lead
}

/**
 * Mesmas barreiras da rota REST /api/v1/leads/[id] para escrita: função do membro
 * (gerente, SDR ou Closer) e autorização do lead para o perfil. Retorna o erro MCP ou null.
 */
export async function requireMcpLeadWriteAccess(teamAccess: TeamAccess, leadId: string) {
  if (!hasLeadActivityAccess(teamAccess.teamMember)) {
    return mcpErrorResult("Acesso negado: função SDR ou Closer necessária para alterar leads.")
  }

  const authorized = await authorizeLeadAccessUseCase.execute({
    leadId,
    teamId: teamAccess.teamId,
    profileId: teamAccess.profileId,
    allowTransferredFromTeam: false,
  })
  if (!authorized.isValid) {
    return mcpErrorResult("Lead não encontrado no time autorizado.")
  }
  return null
}

type McpTeamLead = {
  id: string
  teamId?: string | null
  email?: string | null
  closerId?: string | null
}

export function requireMcpTeam(
  context: McpAccessContext,
  teamId?: string
): { team: McpAuthorizedTeamContext } | { error: ReturnType<typeof mcpErrorResult> } {
  const resolved = resolveMcpTeamContext(context, teamId)
  if (!resolved.ok) {
    return { error: mcpErrorResult(resolved.message) }
  }
  return { team: resolved.team }
}
