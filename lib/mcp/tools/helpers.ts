import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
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
