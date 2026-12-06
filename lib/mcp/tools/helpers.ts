import type { McpAccessContext } from "@/lib/mcp/auth/getMcpAccess"
import { checkMcpToolPermission } from "@/lib/mcp/auth/getMcpAccess"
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
  kind: "read" | "write"
) {
  const check = checkMcpToolPermission(context, scope, kind)
  if (!check.allowed) {
    return mcpErrorResult(check.message)
  }
  return null
}
