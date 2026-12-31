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
      position?: number
      videoStoragePath?: string | null
      videoSizeBytes?: number | null
      audioStoragePath?: string
      audioSizeBytes?: number
      mimeType?: string
      durationSeconds?: number | null
    }

    const output = await studioMeetRecordingsUseCase.registerChunk({
      teamId: auth.access.teamId,
      code,
      actorProfileId: auth.access.profileId,
      recordingSessionId: body.recordingSessionId ?? "",
      position: typeof body.position === "number" ? body.position : -1,
      videoStoragePath: body.videoStoragePath ?? null,
      videoSizeBytes: body.videoSizeBytes ?? null,
      audioStoragePath: body.audioStoragePath ?? "",
      audioSizeBytes: typeof body.audioSizeBytes === "number" ? body.audioSizeBytes : 0,
      mimeType: body.mimeType ?? "audio/webm",
      durationSeconds: body.durationSeconds ?? null,
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[StudioMeetRegisterChunkRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao registrar chunk."], null), {
      status: 500,
    })
  }
}
