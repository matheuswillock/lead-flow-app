import { NextRequest, NextResponse, connection } from "next/server"
import { Output } from "@/lib/output"
import { publicTeamRegistrationUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { consumeBillingRateLimit } from "@/lib/billing/billing-rate-limit"
import { getClientIpFromRequest } from "@/lib/http/get-client-ip"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { personDataSchema } from "@/lib/teams/team-registration"

type RouteContext = { params: Promise<{ token: string }> }

/** Uma equipe inteira pode se cadastrar da mesma rede do escritório: o teto barra robô, não a equipe. */
const SUBMIT_LIMIT = { limit: 30, windowMs: 10 * 60_000 }

function failure(status: number, message: string, headers?: HeadersInit): NextResponse {
  return NextResponse.json(new Output(false, [], [message], null), { status, headers })
}

function logError(method: string, error: unknown): void {
  console.error(`[TeamRegistrationRoute][${method}]`, {
    message: error instanceof Error ? error.message : "unknown",
  })
}

/**
 * GET /api/v1/team-registration/[token] (pública)
 * Nome da conta que enviou o link, ou 404 quando ele venceu ou foi cancelado.
 */
export async function GET(_request: NextRequest, { params }: RouteContext) {
  await connection()
  try {
    const { output, status } = await publicTeamRegistrationUseCase.getLink((await params).token)
    return NextResponse.json(output, { status })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    logError("GET", error)
    return failure(500, "Não foi possível abrir o link. Tente de novo em instantes.")
  }
}

/**
 * POST /api/v1/team-registration/[token] (pública)
 * Recebe nome, telefone e e-mail do funcionário para o gestor aprovar.
 */
export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const rateLimit = await consumeBillingRateLimit(
      `team-registration:${getClientIpFromRequest(request)}`,
      SUBMIT_LIMIT
    )
    if (!rateLimit.allowed) {
      return failure(429, "Muitas tentativas. Aguarde alguns minutos e tente de novo.", {
        "Retry-After": String(rateLimit.retryAfterSeconds),
      })
    }
    const person = personDataSchema.safeParse(await request.json().catch(() => null))
    if (!person.success) {
      return NextResponse.json(new Output(false, [], person.error.issues.map((issue) => issue.message), null), {
        status: 400,
      })
    }
    const { output, status } = await publicTeamRegistrationUseCase.submit((await params).token, person.data)
    return NextResponse.json(output, { status })
  } catch (error) {
    logError("POST", error)
    return failure(500, "Não foi possível enviar o cadastro. Tente de novo em instantes.")
  }
}
