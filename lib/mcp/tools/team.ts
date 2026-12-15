import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { McpAccessContext } from "@/lib/mcp/auth/getMcpAccess"
import { mcpTextResult } from "./helpers"

export function registerTeamTools(server: McpServer, context: McpAccessContext) {
  server.registerTool(
    "studio_list_my_teams",
    {
      description:
        "Retorna os times autorizados pelo token OAuth atual, incluindo o ID, nome e nível de acesso (master, manager ou operator) do usuário. Se houver mais de um time, pergunte ao usuário qual time deseja consultar ou editar e passe o teamId correspondente nas demais ferramentas.",
      annotations: {
        title: "Consultar times autorizados",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const authorizedTeams =
        context.authorizedTeams && context.authorizedTeams.length > 0
          ? context.authorizedTeams
          : [
              {
                teamAccess: context.teamAccess,
                teamName: context.teamName,
                roleLevel: context.roleLevel,
              },
            ]

      return mcpTextResult({
        total: authorizedTeams.length,
        requiresTeamIdSelection: authorizedTeams.length > 1,
        teams: authorizedTeams.map((item) => ({
          id: item.teamAccess.teamId,
          name: item.teamName,
          roleLevel: item.roleLevel,
          role: item.teamAccess.teamMember.role,
          accountAccessMode: item.teamAccess.accountAccessMode ?? "full",
          scopes: context.scopes,
        })),
      })
    }
  )
}
