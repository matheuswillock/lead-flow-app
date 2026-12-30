import { NextResponse, type NextRequest } from "next/server"
import { moderateStudioMeetUseCase } from "@/app/api/useCases/studioMeet/StudioMeetComposition"
import { getStudioMeetAccess } from "@/app/api/v1/studio-meet/utils/getStudioMeetAccess"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { Output } from "@/lib/output"

type RouteContext = { params: Promise<{ teamId: string; code: string }> }

type ModerationAction = "mute_audio" | "mute_video" | "kick"
const ALLOWED_ACTIONS: ModerationAction[] = ["mute_audio", "mute_video", "kick"]

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { teamId, code } = await context.params
    const auth = await getStudioMeetAccess(request, teamId)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }

    const body = (await request.json().catch(() => ({}))) as {
      targetIdentity?: string
      action?: ModerationAction
      trackSid?: string
    }

    if (!body.targetIdentity || !body.action || !ALLOWED_ACTIONS.includes(body.action)) {
      return NextResponse.json(new Output(false, [], ["Parâmetros de moderação inválidos."], null), { status: 400 })
    }

    const output = await moderateStudioMeetUseCase.execute({
      teamId: auth.access.teamId,
      code,
      actorProfileId: auth.access.profileId,
      targetIdentity: body.targetIdentity,
      action: body.action,
      trackSid: body.trackSid,
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[StudioMeetModerateRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao aplicar moderação."], null), { status: 500 })
  }
}
