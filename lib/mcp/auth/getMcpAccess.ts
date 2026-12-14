import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { isTeamWriteBlockedByBilling } from "@/app/api/v1/utils/teamAccess"
import { mcpOAuthRepository } from "@/app/api/infra/data/repositories/mcpOAuth/McpOAuthRepository"
import { accountAccessDecisionUseCase } from "@/app/api/useCases/accountAccessDecision/AccountAccessDecisionUseCase"
import type { AccountAccessDecision } from "@/app/api/shared/accountAccessDecision/types"
import { resolveTimezone } from "@/lib/dates"
import { hasMcpScope, type McpScope } from "@/lib/mcp/scopes"
import { verifyMcpAccessToken } from "./jwt"

export type McpRoleLevel = "master" | "manager" | "operator"

export type McpAuthorizedTeamContext = {
  teamAccess: TeamAccess
  teamName: string
  roleLevel: McpRoleLevel
}

export type McpAccessContext = {
  teamAccess: TeamAccess
  teamName: string
  roleLevel: McpRoleLevel
  authorizedTeams: McpAuthorizedTeamContext[]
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

  const requestedTeamIds =
    jwt.team_ids && jwt.team_ids.length > 0 ? jwt.team_ids : [jwt.team_id]

  const multiLookup =
    typeof mcpOAuthRepository.findAccessContexts === "function"
      ? await mcpOAuthRepository.findAccessContexts(jwt.grant_id, requestedTeamIds, jwt.sub)
      : null

  const fallbackLookup =
    !multiLookup && typeof mcpOAuthRepository.findAccessContext === "function"
      ? await mcpOAuthRepository.findAccessContext(jwt.grant_id, jwt.team_id, jwt.sub)
      : null

  const resolvedLookup =
    multiLookup ??
    (fallbackLookup
      ? {
          grant: fallbackLookup.grant,
          profile: fallbackLookup.profile,
          authorizedTeams: [
            {
              team: fallbackLookup.team,
              teamMember: fallbackLookup.teamMember,
            },
          ],
        }
      : null)

  if (!resolvedLookup || resolvedLookup.authorizedTeams.length === 0) {
    return {
      ok: false,
      status: 401,
      message: "Conexão MCP revogada ou usuário sem vínculo ativo no time.",
    }
  }

  const accessibleTeams: McpAuthorizedTeamContext[] = []
  let lastRestrictionMessage: string | null = null

  for (const item of resolvedLookup.authorizedTeams) {
    const decisionOutput = await accountAccessDecisionUseCase.execute({
      profileId: resolvedLookup.profile.id,
      teamId: item.team.id,
    })
    const decision = decisionOutput.result as AccountAccessDecision | null

    if (!decisionOutput.isValid || !decision || decision.state === "restricted") {
      lastRestrictionMessage =
        decisionOutput.errorMessages.join(" ") ||
        "Assinatura ou acesso da conta inativo para este time."
      continue
    }

    const isMaster = item.team.masterId === resolvedLookup.profile.id
    const { teamMember } = item

    const teamAccess: TeamAccess = {
      supabaseId: resolvedLookup.profile.supabaseId,
      teamId: item.team.id,
      profileId: resolvedLookup.profile.id,
      profileEmail: resolvedLookup.profile.email,
      profileName: resolvedLookup.profile.fullName,
      isMaster,
      managerId: item.team.masterId,
      canCreateAccountUsers: teamMember.role === "manager" && teamMember.canCreateAccountUsers === true,
      canManageAccountTeams: teamMember.role === "manager" && teamMember.canManageAccountTeams === true,
      canTransferAccountLeads:
        (teamMember.role === "manager" || teamMember.role === "backoffice") &&
        teamMember.canTransferAccountLeads === true,
      canViewAllTeams:
        (teamMember.role === "manager" || teamMember.role === "backoffice") &&
        teamMember.canViewAllTeams === true,
      userTimezone: resolveTimezone(resolvedLookup.profile.timezone),
      accountAccessDecision: decision,
      accountAccessMode: decision.state === "read_only" ? "read_only" : "full",
      teamMember: {
        role: teamMember.role,
        functions: teamMember.functions,
      },
    }

    accessibleTeams.push({
      teamAccess,
      teamName: item.team.name,
      roleLevel: resolveMcpRoleLevel(isMaster, teamMember.role),
    })
  }

  if (accessibleTeams.length === 0) {
    return {
      ok: false,
      status: 403,
      message: lastRestrictionMessage ?? "Assinatura ou acesso da conta inativo para este time.",
    }
  }

  void mcpOAuthRepository.touchGrantLastUsed(resolvedLookup.grant.id).catch(() => null)

  const primaryTeam = accessibleTeams[0]
  return {
    ok: true,
    context: {
      teamAccess: primaryTeam.teamAccess,
      teamName: primaryTeam.teamName,
      roleLevel: primaryTeam.roleLevel,
      authorizedTeams: accessibleTeams,
      grantId: resolvedLookup.grant.id,
      clientId: resolvedLookup.grant.clientId,
      scopes: resolvedLookup.grant.scopes,
    },
  }
}

export function resolveMcpTeamContext(
  context: McpAccessContext,
  teamId?: string
): { ok: true; team: McpAuthorizedTeamContext } | { ok: false; message: string } {
  const teams =
    context.authorizedTeams && context.authorizedTeams.length > 0
      ? context.authorizedTeams
      : [
          {
            teamAccess: context.teamAccess,
            teamName: context.teamName,
            roleLevel: context.roleLevel,
          },
        ]

  const availableSummary = teams
    .map((item) => `${item.teamName} (${item.teamAccess.teamId})`)
    .join(", ")

  if (teamId) {
    const matched = teams.find((item) => item.teamAccess.teamId === teamId)
    if (!matched) {
      return {
        ok: false,
        message: `Time '${teamId}' não está autorizado neste token OAuth. Times disponíveis: ${availableSummary}.`,
      }
    }
    return { ok: true, team: matched }
  }

  if (teams.length === 1) {
    return { ok: true, team: teams[0] }
  }

  return {
    ok: false,
    message: `Múltiplos times autorizados neste token OAuth. Pergunte ao usuário em qual time deseja realizar a consulta ou escrita e informe o parâmetro teamId. Times autorizados: ${availableSummary}.`,
  }
}

export function checkMcpToolPermission(
  context: McpAccessContext,
  requiredScope: McpScope,
  kind: "read" | "write",
  teamAccessOverride?: TeamAccess
): { allowed: true } | { allowed: false; message: string } {
  if (!hasMcpScope(context.scopes, requiredScope)) {
    return {
      allowed: false,
      message: `Escopo insuficiente: a operação exige '${requiredScope}'.`,
    }
  }

  const targetTeamAccess = teamAccessOverride ?? context.teamAccess
  if (kind === "write" && isTeamWriteBlockedByBilling(targetTeamAccess)) {
    return {
      allowed: false,
      message: "A conta está em modo somente leitura até a regularização do pagamento.",
    }
  }

  return { allowed: true }
}
