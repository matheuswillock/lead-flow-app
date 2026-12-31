import { NextResponse, type NextRequest } from "next/server"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerSgsAnalyticsUseCase } from "@/app/api/useCases/dialer/DialerSgsAnalyticsUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { parsePeriodParams, resolveSgsResponse } from "../sgsRouteHelper"

export async function GET(request: NextRequest) {
  console.info("[DialerSgsAgentsRoute][GET] iniciado")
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

    const output = await dialerSgsAnalyticsUseCase.listAgentsReport(auth.access, parsed.data)
    return resolveSgsResponse(output)
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerSgsAgentsRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao carregar agentes da discadora."], null),
      { status: 500 },
    )
  }
}
