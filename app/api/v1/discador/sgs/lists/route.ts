import { NextResponse, type NextRequest } from "next/server"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerSgsAnalyticsUseCase } from "@/app/api/useCases/dialer/DialerSgsAnalyticsUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { resolveSgsResponse } from "../sgsRouteHelper"

export async function GET(request: NextRequest) {
  console.info("[DialerSgsListsRoute][GET] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const output = await dialerSgsAnalyticsUseCase.listMailingLists(auth.access)
    return resolveSgsResponse(output)
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerSgsListsRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao carregar listas da discadora."], null),
      { status: 500 },
    )
  }
}
