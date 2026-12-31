import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerSgsUseCase } from "@/app/api/useCases/dialer/DialerSgsUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { resolveSgsResponse } from "../../sgsRouteHelper"

const callIdParamSchema = z.string().uuid("Identificador da ligação inválido.")

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ callId: string }> },
) {
  console.info("[DialerSgsRecordingRoute][GET] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const { callId } = await context.params
    const parsedId = callIdParamSchema.safeParse(callId)
    if (!parsedId.success) {
      return NextResponse.json(
        new Output(false, [], [parsedId.error.issues[0]?.message ?? "Identificador inválido."], null),
        { status: 400 },
      )
    }

    const output = await dialerSgsUseCase.getRecordingAccess(auth.access, parsedId.data)
    return resolveSgsResponse(output)
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerSgsRecordingRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao obter gravação da ligação."], null),
      { status: 500 },
    )
  }
}
