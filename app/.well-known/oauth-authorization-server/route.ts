import { NextResponse } from "next/server"
import { getMcpOAuthIssuer } from "@/lib/mcp/auth/jwt"
import { MCP_SCOPES } from "@/lib/mcp/scopes"

export async function GET() {
  const issuer = getMcpOAuthIssuer()

  return NextResponse.json(
    {
      issuer,
      authorization_endpoint: `${issuer}/api/oauth/mcp/authorize`,
      token_endpoint: `${issuer}/api/oauth/mcp/token`,
      registration_endpoint: `${issuer}/api/oauth/mcp/register`,
      scopes_supported: MCP_SCOPES,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      token_endpoint_auth_methods_supported: ["none"],
      code_challenge_methods_supported: ["S256"],
      service_documentation: `${issuer}/llm`,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=300",
      },
    }
  )
}
