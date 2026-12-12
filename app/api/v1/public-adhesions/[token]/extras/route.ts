import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { backofficeAdhesionUseCase } from "@/app/api/useCases/backofficeAdhesion/BackofficeAdhesionUseCase"
import { consumeBillingRateLimit } from "@/lib/billing/billing-rate-limit"
import { getTrustedClientIp } from "@/lib/http/get-trusted-client-ip"
import { hashBackofficeAdhesionToken } from "@/lib/backoffice-adhesions/adhesion-token-validation"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const IP_RATE_LIMIT = { limit: 60, windowMs: 10 * 60_000 }
const TOKEN_RATE_LIMIT = { limit: 60, windowMs: 10 * 60_000 }
// IP não confiável (cabeçalho forjável) cai num balde compartilhado: falha fechada.
const UNTRUSTED_IP_BUCKET = "untrusted-shared"

function readCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}

/**
 * Usuários e times adicionais escolhidos pelo lead no checkout. O token da URL é o escopo: o
 * corpo só traz as quantidades e o valor é sempre recalculado no servidor.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params
    const clientIp = getTrustedClientIp(request.headers) ?? UNTRUSTED_IP_BUCKET
    const ipLimit = await consumeBillingRateLimit(`public-adhesion-extras:${clientIp}`, IP_RATE_LIMIT)
    const tokenLimit = ipLimit.allowed
      ? await consumeBillingRateLimit(
          `public-adhesion-extras-token:${hashBackofficeAdhesionToken(token)}`,
          TOKEN_RATE_LIMIT
        )
      : ipLimit
    if (!tokenLimit.allowed) {
      return NextResponse.json(
        new Output(false, [], ["Muitas tentativas. Aguarde alguns minutos e tente novamente."], null),
        { status: 429, headers: { "Retry-After": String(tokenLimit.retryAfterSeconds) } }
      )
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json(new Output(false, [], ["Payload inválido"], null), { status: 400 })
    }
    const data = body as Record<string, unknown>

    const output = await backofficeAdhesionUseCase.updatePublicExtras(token, {
      extraUsers: readCount(data.extraUsers),
      extraTeams: readCount(data.extraTeams),
    })
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[PublicAdhesionExtrasRoute][PATCH]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
