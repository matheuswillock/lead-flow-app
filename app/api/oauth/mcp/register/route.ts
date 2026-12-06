import { NextRequest, NextResponse } from "next/server"
import { mcpOAuthUseCase } from "@/app/api/useCases/mcpOAuth/McpOAuthUseCase"

const DCR_WINDOW_MS = 60_000
const DCR_MAX_REQUESTS = 20
const dcrRateLimitMap = new Map<string, { count: number; resetAt: number }>()

function allowDcrRequest(ip: string): boolean {
  const now = Date.now()
  const entry = dcrRateLimitMap.get(ip)
  if (!entry || now > entry.resetAt) {
    dcrRateLimitMap.set(ip, { count: 1, resetAt: now + DCR_WINDOW_MS })
    return true
  }
  entry.count += 1
  return entry.count <= DCR_MAX_REQUESTS
}

export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown"

  if (!allowDcrRequest(ip)) {
    return NextResponse.json(
      { error: "too_many_requests", error_description: "Muitas tentativas de registro DCR." },
      { status: 429, headers: { "Retry-After": "60" } }
    )
  }

  let body: { client_name?: string; redirect_uris?: string[] }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: "invalid_request", error_description: "Payload JSON inválido." },
      { status: 400 }
    )
  }

  const output = await mcpOAuthUseCase.registerClient({
    clientName: body.client_name,
    redirectUris: body.redirect_uris ?? [],
  })

  if (!output.isValid) {
    return NextResponse.json(
      {
        error: "invalid_client_metadata",
        error_description: output.errorMessages.join(" "),
      },
      { status: 400 }
    )
  }

  return NextResponse.json(output.result, { status: 201 })
}
