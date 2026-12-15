import { NextResponse, type NextRequest } from "next/server"
import { consumeBillingRateLimit } from "@/lib/billing/billing-rate-limit"
import { Output } from "@/lib/output"

export function isSameOriginPaymentProviderWrite(request: NextRequest): boolean {
  const originHeader = request.headers.get("origin")
  if (!originHeader) return false

  let parsedOrigin: URL
  try {
    parsedOrigin = new URL(originHeader)
  } catch {
    return false
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
  const host = forwardedHost || request.headers.get("host")?.split(",")[0]?.trim()
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()

  if (host) {
    const matchesHost = parsedOrigin.host.toLowerCase() === host.toLowerCase()
    if (matchesHost) {
      if (!forwardedProto) return true
      const expectedProtocol = `${forwardedProto.replace(/:$/, "").toLowerCase()}:`
      return parsedOrigin.protocol === expectedProtocol
    }
  }

  return parsedOrigin.origin === request.nextUrl.origin
}

export async function protectPaymentProviderWrite(
  request: NextRequest,
  profileId: string,
): Promise<NextResponse | null> {
  if (!isSameOriginPaymentProviderWrite(request)) {
    return NextResponse.json(
      new Output(false, [], ["Origem da requisição inválida"], null),
      { status: 403 },
    )
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  const result = await consumeBillingRateLimit(
    `payment-provider-write:${profileId}:${ip}`,
    { limit: 20, windowMs: 60_000 },
  )
  if (result.allowed) return null
  return NextResponse.json(
    new Output(false, [], ["Muitas alterações. Aguarde antes de tentar novamente."], null),
    {
      status: 429,
      headers: { "Retry-After": String(result.retryAfterSeconds) },
    },
  )
}
