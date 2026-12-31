import { NextResponse, type NextRequest } from "next/server"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerOperatorUseCase } from "@/app/api/useCases/dialer/DialerOperatorUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ callId: string }> },
) {
  console.info("[DialerOperatorRecordingRoute][GET] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const { callId } = await context.params
    const output = await dialerOperatorUseCase.getRecordingAccess(auth.access, callId)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerOperatorRecordingRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao obter gravação da ligação."], null),
      { status: 500 },
    )
  }
}
