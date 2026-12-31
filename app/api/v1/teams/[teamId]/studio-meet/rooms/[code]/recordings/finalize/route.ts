import { NextResponse, type NextRequest } from "next/server"
import { studioMeetRecordingsUseCase } from "@/app/api/useCases/studioMeet/StudioMeetComposition"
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
      recordingSessionId?: string
      totalChunks?: number
    }

    const output = await studioMeetRecordingsUseCase.finalizeRecording({
      teamId: auth.access.teamId,
      code,
      actorProfileId: auth.access.profileId,
      recordingSessionId: body.recordingSessionId ?? "",
      totalChunks: typeof body.totalChunks === "number" ? body.totalChunks : 0,
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[StudioMeetFinalizeRecordingRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao finalizar gravação."], null), {
      status: 500,
    })
  }
}
