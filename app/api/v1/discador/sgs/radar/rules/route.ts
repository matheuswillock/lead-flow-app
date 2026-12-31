import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerSgsUseCase } from "@/app/api/useCases/dialer/DialerSgsUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { resolveSgsResponse } from "../../sgsRouteHelper"

const radarRulesPayloadSchema = z.object({
  rules: z.record(z.string(), z.unknown()),
})

export async function PUT(request: NextRequest) {
  console.info("[DialerSgsRadarRulesRoute][PUT] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const body = await request.json().catch(() => null)
    const parsed = radarRulesPayloadSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], ["Payload inválido para atualização de regras do Radar."], null),
        { status: 400 },
      )
    }

    const output = await dialerSgsUseCase.updateRadarRules(auth.access, parsed.data.rules)
    return resolveSgsResponse(output)
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerSgsRadarRulesRoute][PUT]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao atualizar regras do Radar."], null),
      { status: 500 },
    )
  }
}
