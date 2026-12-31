import { NextResponse, type NextRequest } from "next/server"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerSgsUseCase } from "@/app/api/useCases/dialer/DialerSgsUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { resolveSgsResponse } from "../sgsRouteHelper"

export async function GET(request: NextRequest) {
  console.info("[DialerSgsLiveRoute][GET] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const output = await dialerSgsUseCase.getLive(auth.access)
    return resolveSgsResponse(output)
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerSgsLiveRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao carregar agentes ao vivo da discadora."], null),
      { status: 500 },
    )
  }
}
