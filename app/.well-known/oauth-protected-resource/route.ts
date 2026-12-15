import { NextResponse } from "next/server"
import { getMcpOAuthIssuer } from "@/lib/mcp/auth/jwt"
import { MCP_SCOPES } from "@/lib/mcp/scopes"

export async function GET() {
  const issuer = getMcpOAuthIssuer()

  return NextResponse.json(
    {
      resource: `${issuer}/api/mcp`,
      authorization_servers: [issuer],
      scopes_supported: MCP_SCOPES,
      bearer_methods_supported: ["header"],
      resource_name: "Corretor Studio MCP",
      resource_documentation: `${issuer}/llm`,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=300",
      },
    }
  )
}
