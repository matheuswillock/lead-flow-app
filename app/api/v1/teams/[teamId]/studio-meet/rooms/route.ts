import { NextResponse, type NextRequest, connection } from "next/server"
import { studioMeetRoomsUseCase } from "@/app/api/useCases/studioMeet/StudioMeetComposition"
import { getStudioMeetAccess } from "@/app/api/v1/studio-meet/utils/getStudioMeetAccess"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { Output } from "@/lib/output"

type RouteContext = { params: Promise<{ teamId: string }> }

export async function GET(request: NextRequest, context: RouteContext) {
  await connection()
  try {
    const { teamId } = await context.params
    const auth = await getStudioMeetAccess(request, teamId)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }

    const output = await studioMeetRoomsUseCase.listRooms(auth.access.teamId)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[StudioMeetRoomsRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao listar salas."], null), { status: 500 })
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { teamId } = await context.params
    const auth = await getStudioMeetAccess(request, teamId)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }

    const body = (await request.json().catch(() => ({}))) as {
      title?: string
      startsAt?: string
      durationMinutes?: number
      leadId?: string | null
    }

    const startsAt = body.startsAt ? new Date(body.startsAt) : new Date()
    const output = await studioMeetRoomsUseCase.createRoom({
      teamId: auth.access.teamId,
      organizerProfileId: auth.access.profileId,
      title: body.title ?? "",
      startsAt,
      durationMinutes: body.durationMinutes,
      leadId: body.leadId ?? null,
    })

    return NextResponse.json(output, { status: output.isValid ? 201 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[StudioMeetRoomsRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao criar sala."], null), { status: 500 })
  }
}
