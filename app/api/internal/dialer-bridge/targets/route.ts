import { NextResponse, type NextRequest } from "next/server"
import { dialerBridgeTargetsUseCase } from "@/app/api/useCases/dialer/DialerBridgeTargetsUseCase"
import { verifyConstantTimeToken } from "@/lib/dialer-provider/credential-cipher"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

export async function GET(request: NextRequest) {
  console.info("[DialerBridgeTargetsRoute][GET] iniciado")
  try {
    const configuredToken = process.env.DIALER_BRIDGE_API_TOKEN?.trim()
    if (!configuredToken) {
      return NextResponse.json(
        new Output(false, [], ["Ponte de tempo real não configurada."], null),
        { status: 503 },
      )
    }

    const authHeader = request.headers.get("authorization") ?? ""
    const providedToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : ""
    if (!verifyConstantTimeToken(providedToken, configuredToken)) {
      return NextResponse.json(
        new Output(false, [], ["Não autorizado."], null),
        { status: 401 },
      )
    }

    const output = await dialerBridgeTargetsUseCase.listActiveTargets()
    return NextResponse.json(output, { status: output.isValid ? 200 : 500 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerBridgeTargetsRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao listar alvos de tempo real da discadora."], null),
      { status: 500 },
    )
  }
}
