import { NextRequest, NextResponse } from "next/server"
import { mcpOAuthUseCase } from "@/app/api/useCases/mcpOAuth/McpOAuthUseCase"

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const clientId = searchParams.get("client_id") ?? ""
  const redirectUri = searchParams.get("redirect_uri") ?? ""
  const responseType = searchParams.get("response_type") ?? ""
  const codeChallenge = searchParams.get("code_challenge") ?? ""
  const codeChallengeMethod = searchParams.get("code_challenge_method") ?? ""
  const state = searchParams.get("state") ?? ""
  const scope = searchParams.get("scope") ?? ""
  const resource = searchParams.get("resource") ?? ""

  const output = await mcpOAuthUseCase.validateAuthorizeParams({
    clientId,
    redirectUri,
    responseType,
    codeChallenge,
    codeChallengeMethod,
    state,
    scope,
    resource: resource || undefined,
  })

  if (!output.isValid) {
    return NextResponse.json(
      {
        error: "invalid_request",
        error_description: output.errorMessages.join(" "),
      },
      { status: 400 }
    )
  }

  const consentUrl = new URL("/oauth/mcp/consent", request.url)
  consentUrl.searchParams.set("client_id", clientId)
  consentUrl.searchParams.set("redirect_uri", redirectUri)
  consentUrl.searchParams.set("response_type", responseType)
  consentUrl.searchParams.set("code_challenge", codeChallenge)
  consentUrl.searchParams.set("code_challenge_method", codeChallengeMethod)
  if (state) consentUrl.searchParams.set("state", state)
  if (scope) consentUrl.searchParams.set("scope", scope)
  if (resource) consentUrl.searchParams.set("resource", resource)

  return NextResponse.redirect(consentUrl)
}
