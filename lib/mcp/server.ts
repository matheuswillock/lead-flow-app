import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { McpAccessContext } from "@/lib/mcp/auth/getMcpAccess"
import { registerTeamTools } from "./tools/team"
import { registerCrmTools } from "./tools/crm"
import { registerCalendarTools } from "./tools/calendar"
import { registerSimulatorTools } from "./tools/simulator"

export function createCorretorStudioMcpServer(context: McpAccessContext): McpServer {
  const server = new McpServer({
    name: "Corretor Studio MCP",
    version: "1.0.0",
  })

  registerTeamTools(server, context)
  registerCrmTools(server, context)
  registerCalendarTools(server, context)
  registerSimulatorTools(server, context)

  return server
}
