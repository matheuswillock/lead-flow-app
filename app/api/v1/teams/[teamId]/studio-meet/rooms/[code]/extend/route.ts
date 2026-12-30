import { NextResponse, type NextRequest, connection } from "next/server"
import { extendStudioMeetRoomUseCase } from "@/app/api/useCases/studioMeet/StudioMeetComposition"
import { getStudioMeetAccess } from "@/app/api/v1/studio-meet/utils/getStudioMeetAccess"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { Output } from "@/lib/output"

type RouteContext = { params: Promise<{ teamId: string; code: string }> }

export async function GET(request: NextRequest, context: RouteContext) {
  await connection()
  try {
    const { teamId, code } = await context.params
    const auth = await getStudioMeetAccess(request, teamId)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }

    const output = await extendStudioMeetRoomUseCase.getContext({
      teamId: auth.access.teamId,
      code,
    })
    return NextResponse.json(output, { status: output.isValid ? 200 : 404 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[StudioMeetExtendRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao consultar prorrogação."], null), { status: 500 })
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { teamId, code } = await context.params
    const auth = await getStudioMeetAccess(request, teamId)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }

    const body = (await request.json().catch(() => ({}))) as { incrementMinutes?: number }
    const output = await extendStudioMeetRoomUseCase.extend({
      teamId: auth.access.teamId,
      code,
      actorProfileId: auth.access.profileId,
      incrementMinutes: body.incrementMinutes,
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[StudioMeetExtendRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao prorrogar reunião."], null), { status: 500 })
  }
}
