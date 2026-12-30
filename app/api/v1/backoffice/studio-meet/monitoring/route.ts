import { NextResponse, type NextRequest, connection } from "next/server"
import { backofficeStudioMeetUseCase } from "@/app/api/useCases/studioMeet/StudioMeetComposition"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { Output } from "@/lib/output"

export async function GET(request: NextRequest) {
  await connection()
  try {
    const accessResult = await getBackofficeAccess(request)
    if (accessResult.error) {
      return NextResponse.json(accessResult.error, { status: accessResult.status })
    }

    const output = await backofficeStudioMeetUseCase.getMonitoring()
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeStudioMeetMonitoringRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
