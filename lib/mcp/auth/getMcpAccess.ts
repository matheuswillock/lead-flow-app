import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { isTeamWriteBlockedByBilling } from "@/app/api/v1/utils/teamAccess"
import { mcpOAuthRepository } from "@/app/api/infra/data/repositories/mcpOAuth/McpOAuthRepository"
import { accountAccessDecisionUseCase } from "@/app/api/useCases/accountAccessDecision/AccountAccessDecisionUseCase"
import type { AccountAccessDecision } from "@/app/api/shared/accountAccessDecision/types"
import { resolveTimezone } from "@/lib/dates"
import { hasMcpScope, type McpScope } from "@/lib/mcp/scopes"
import { verifyMcpAccessToken } from "./jwt"

export type McpRoleLevel = "master" | "manager" | "operator"

export type McpAccessContext = {
  teamAccess: TeamAccess
  teamName: string
  roleLevel: McpRoleLevel
  grantId: string
  clientId: string
  scopes: string[]
}

export type McpAccessResult =
  | { ok: true; context: McpAccessContext }
  | { ok: false; status: number; message: string }

function resolveMcpRoleLevel(isMaster: boolean, role: string): McpRoleLevel {
  if (isMaster) return "master"
  if (role === "manager" || role === "backoffice") return "manager"
  return "operator"
}

export async function getMcpAccess(bearerToken?: string | null): Promise<McpAccessResult> {
  if (!bearerToken) {
    return {
      ok: false,
      status: 401,
      message: "Token Bearer ausente. Reautorize o conector Corretor Studio MCP via OAuth 2.1.",
    }
  }

  const jwt = await verifyMcpAccessToken(bearerToken)
  if (!jwt) {
    return {
      ok: false,
      status: 401,
      message: "Token MCP inválido ou expirado. Reautorize o conector Corretor Studio MCP.",
    }
  }

  const lookup = await mcpOAuthRepository.findAccessContext(jwt.grant_id, jwt.team_id, jwt.sub)
  if (!lookup) {
    return {
      ok: false,
      status: 401,
      message: "Conexão MCP revogada ou usuário sem vínculo ativo no time.",
    }
  }

  const decisionOutput = await accountAccessDecisionUseCase.execute({
    profileId: lookup.profile.id,
    teamId: lookup.team.id,
  })
  const decision = decisionOutput.result as AccountAccessDecision | null

  if (!decisionOutput.isValid || !decision || decision.state === "restricted") {
    return {
      ok: false,
      status: 403,
      message:
        decisionOutput.errorMessages.join(" ") ||
        "Assinatura ou acesso da conta inativo para este time.",
    }
  }

  const isMaster = lookup.team.masterId === lookup.profile.id
  const { teamMember } = lookup

  const teamAccess: TeamAccess = {
    supabaseId: lookup.profile.supabaseId,
    teamId: lookup.team.id,
    profileId: lookup.profile.id,
    profileEmail: lookup.profile.email,
    profileName: lookup.profile.fullName,
    isMaster,
    managerId: lookup.team.masterId,
    canCreateAccountUsers: teamMember.role === "manager" && teamMember.canCreateAccountUsers === true,
    canManageAccountTeams: teamMember.role === "manager" && teamMember.canManageAccountTeams === true,
    canTransferAccountLeads:
      (teamMember.role === "manager" || teamMember.role === "backoffice") &&
      teamMember.canTransferAccountLeads === true,
    canViewAllTeams:
      (teamMember.role === "manager" || teamMember.role === "backoffice") &&
      teamMember.canViewAllTeams === true,
    userTimezone: resolveTimezone(lookup.profile.timezone),
    accountAccessDecision: decision,
    accountAccessMode: decision.state === "read_only" ? "read_only" : "full",
    teamMember: {
      role: teamMember.role,
      functions: teamMember.functions,
    },
  }

  void mcpOAuthRepository.touchGrantLastUsed(lookup.grant.id).catch(() => null)

  return {
    ok: true,
    context: {
      teamAccess,
      teamName: lookup.team.name,
      roleLevel: resolveMcpRoleLevel(isMaster, teamMember.role),
      grantId: lookup.grant.id,
      clientId: lookup.grant.clientId,
      scopes: lookup.grant.scopes,
    },
  }
}

export function checkMcpToolPermission(
  context: McpAccessContext,
  requiredScope: McpScope,
  kind: "read" | "write"
): { allowed: true } | { allowed: false; message: string } {
  if (!hasMcpScope(context.scopes, requiredScope)) {
    return {
      allowed: false,
      message: `Escopo insuficiente: a operação exige '${requiredScope}'.`,
    }
  }

  if (kind === "write" && isTeamWriteBlockedByBilling(context.teamAccess)) {
    return {
      allowed: false,
      message: "A conta está em modo somente leitura até a regularização do pagamento.",
    }
  }

  return { allowed: true }
}
