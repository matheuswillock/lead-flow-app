import { NextRequest, NextResponse } from "next/server"
import { createSupabaseServer } from "@/lib/supabase/server"
import { mcpOAuthUseCase } from "@/app/api/useCases/mcpOAuth/McpOAuthUseCase"

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServer()
  const { data: { user } } = (await supabase?.auth.getUser()) ?? { data: { user: null } }

  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 })
  }

  const { searchParams } = request.nextUrl
  const clientId = searchParams.get("client_id") ?? ""
  const redirectUri = searchParams.get("redirect_uri") ?? ""
  const scope = searchParams.get("scope") ?? ""

  const output = await mcpOAuthUseCase.getConsentContext({
    supabaseId: user.id,
    clientId,
    redirectUri,
    scope,
  })

  if (!output.isValid) {
    return NextResponse.json({ error: output.errorMessages.join(" ") }, { status: 400 })
  }

  return NextResponse.json(output.result)
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServer()
  const { data: { user } } = (await supabase?.auth.getUser()) ?? { data: { user: null } }

  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 })
  }

  let body: {
    clientId?: string
    teamId?: string
    redirectUri?: string
    codeChallenge?: string
    codeChallengeMethod?: string
    scope?: string
    resource?: string
  }

  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 })
  }

  const output = await mcpOAuthUseCase.approveConsent({
    supabaseId: user.id,
    clientId: body.clientId ?? "",
    teamId: body.teamId ?? "",
    redirectUri: body.redirectUri ?? "",
    codeChallenge: body.codeChallenge ?? "",
    codeChallengeMethod: body.codeChallengeMethod ?? "",
    scope: body.scope,
    resource: body.resource,
  })

  if (!output.isValid) {
    return NextResponse.json({ error: output.errorMessages.join(" ") }, { status: 400 })
  }

  return NextResponse.json(output.result)
}
