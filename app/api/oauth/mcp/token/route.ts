import { NextRequest, NextResponse } from "next/server"
import { mcpOAuthUseCase } from "@/app/api/useCases/mcpOAuth/McpOAuthUseCase"

async function parseTokenBody(request: NextRequest): Promise<Record<string, string>> {
  const contentType = request.headers.get("content-type") ?? ""
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const form = await request.formData()
    const record: Record<string, string> = {}
    for (const [key, value] of form.entries()) {
      if (typeof value === "string") {
        record[key] = value
      }
    }
    return record
  }

  const json = await request.json()
  return typeof json === "object" && json !== null ? (json as Record<string, string>) : {}
}

export async function POST(request: NextRequest) {
  let params: Record<string, string>
  try {
    params = await parseTokenBody(request)
  } catch {
    return NextResponse.json(
      { error: "invalid_request", error_description: "Corpo da requisição inválido." },
      { status: 400 }
    )
  }

  const grantType = params.grant_type

  if (grantType === "authorization_code") {
    const output = await mcpOAuthUseCase.exchangeAuthorizationCode({
      code: params.code ?? "",
      clientId: params.client_id ?? "",
      redirectUri: params.redirect_uri ?? "",
      codeVerifier: params.code_verifier ?? "",
      resource: params.resource,
    })

    if (!output.isValid) {
      return NextResponse.json(
        { error: "invalid_grant", error_description: output.errorMessages.join(" ") },
        { status: 400 }
      )
    }

    return NextResponse.json(output.result, {
      headers: { "Cache-Control": "no-store", Pragma: "no-cache" },
    })
  }

  if (grantType === "refresh_token") {
    const output = await mcpOAuthUseCase.exchangeRefreshToken({
      refreshToken: params.refresh_token ?? "",
      clientId: params.client_id,
      resource: params.resource,
    })

    if (!output.isValid) {
      return NextResponse.json(
        { error: "invalid_grant", error_description: output.errorMessages.join(" ") },
        { status: 400 }
      )
    }

    return NextResponse.json(output.result, {
      headers: { "Cache-Control": "no-store", Pragma: "no-cache" },
    })
  }

  return NextResponse.json(
    { error: "unsupported_grant_type", error_description: "grant_type não suportado." },
    { status: 400 }
  )
}
