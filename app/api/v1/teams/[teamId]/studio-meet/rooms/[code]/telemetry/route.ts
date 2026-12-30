import { NextResponse, type NextRequest } from "next/server"
import { studioMeetRoomsUseCase } from "@/app/api/useCases/studioMeet/StudioMeetComposition"
import { getStudioMeetAccess } from "@/app/api/v1/studio-meet/utils/getStudioMeetAccess"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { Output } from "@/lib/output"

type RouteContext = { params: Promise<{ teamId: string; code: string }> }

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { teamId, code } = await context.params
    const auth = await getStudioMeetAccess(request, teamId)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }

    const body = (await request.json().catch(() => ({}))) as {
      samples?: Array<{
        resolutionHeight?: number | null
        fps?: number | null
        bitrateKbps?: number | null
        packetLossPercent?: number | null
        rttMs?: number | null
        qualityLimitationReason?: string | null
      }>
    }

    const output = await studioMeetRoomsUseCase.recordQualitySamples({
      teamId: auth.access.teamId,
      code,
      participantIdentity: `member:${auth.access.profileId}`,
      samples: Array.isArray(body.samples) ? body.samples : [],
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[StudioMeetTelemetryRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao registrar telemetria."], null), { status: 500 })
  }
}
