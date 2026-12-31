import { NextResponse, type NextRequest } from "next/server"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerSgsAnalyticsUseCase } from "@/app/api/useCases/dialer/DialerSgsAnalyticsUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { parsePeriodParams, resolveSgsResponse } from "../sgsRouteHelper"

export async function GET(request: NextRequest) {
  console.info("[DialerSgsLoginRoute][GET] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const parsed = parsePeriodParams(request.nextUrl.searchParams)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], ["Parâmetros de período inválidos."], null),
        { status: 400 },
      )
    }

    const output = await dialerSgsAnalyticsUseCase.getLoginReport(auth.access, parsed.data)
    return resolveSgsResponse(output)
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerSgsLoginRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao carregar relatório de presença da discadora."], null),
      { status: 500 },
    )
  }
}
