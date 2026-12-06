import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { McpAccessContext } from "@/lib/mcp/auth/getMcpAccess"
import { mcpTextResult } from "./helpers"

export function registerTeamTools(server: McpServer, context: McpAccessContext) {
  server.registerTool(
    "studio_list_my_teams",
    {
      description:
        "Retorna exclusivamente o time autorizado pelo token OAuth atual, incluindo o nível de acesso (master, manager ou operator) do usuário.",
      annotations: {
        title: "Consultar time autorizado",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      return mcpTextResult({
        team: {
          id: context.teamAccess.teamId,
          name: context.teamName,
          roleLevel: context.roleLevel,
          role: context.teamAccess.teamMember.role,
          accountAccessMode: context.teamAccess.accountAccessMode ?? "full",
          scopes: context.scopes,
        },
      })
    }
  )
}
