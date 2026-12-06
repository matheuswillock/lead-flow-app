import { NextRequest, NextResponse } from "next/server"
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
import { getMcpAccess } from "@/lib/mcp/auth/getMcpAccess"
import { getMcpOAuthIssuer } from "@/lib/mcp/auth/jwt"
import { checkMcpRateLimit } from "@/lib/mcp/rate-limit"
import { createCorretorStudioMcpServer } from "@/lib/mcp/server"

export const maxDuration = 60

function extractBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization")
  if (!authHeader) return null
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim())
  return match?.[1]?.trim() || null
}

export async function POST(request: NextRequest) {
  const bearerToken = extractBearerToken(request)
  const accessResult = await getMcpAccess(bearerToken)

  if (!accessResult.ok) {
    const issuer = getMcpOAuthIssuer()
    const headers: Record<string, string> = {}
    if (accessResult.status === 401) {
      headers["WWW-Authenticate"] =
        `Bearer resource_metadata="${issuer}/.well-known/oauth-protected-resource"`
    }
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: { code: -32001, message: accessResult.message },
        id: null,
      },
      { status: accessResult.status, headers }
    )
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown"

  const rate = checkMcpRateLimit({
    ip,
    clientId: accessResult.context.clientId,
    profileId: accessResult.context.teamAccess.profileId,
  })

  if (!rate.allowed) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: { code: -32002, message: "Limite de requisições MCP atingido. Tente novamente em instantes." },
        id: null,
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    )
  }

  const server = createCorretorStudioMcpServer(accessResult.context)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })

  await server.connect(transport)
  try {
    return await transport.handleRequest(request)
  } finally {
    await server.close().catch(() => null)
  }
}

export async function GET() {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      error: { code: -32000, message: "Método GET não suportado no transporte stateless. Use POST." },
      id: null,
    },
    { status: 405, headers: { Allow: "POST" } }
  )
}

export async function DELETE() {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      error: { code: -32000, message: "Sessão stateless: DELETE não aplicável." },
      id: null,
    },
    { status: 405, headers: { Allow: "POST" } }
  )
}
