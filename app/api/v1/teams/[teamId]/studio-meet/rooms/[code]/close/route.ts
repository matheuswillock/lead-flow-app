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

    const output = await studioMeetRoomsUseCase.closeRoom({
      teamId: auth.access.teamId,
      code,
      actorProfileId: auth.access.profileId,
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[StudioMeetCloseRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao encerrar sala."], null), { status: 500 })
  }
}
