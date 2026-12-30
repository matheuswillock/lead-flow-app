import { NextResponse, type NextRequest, connection } from "next/server"
import { issueStudioMeetTokenUseCase } from "@/app/api/useCases/studioMeet/StudioMeetComposition"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { Output } from "@/lib/output"

type RouteContext = { params: Promise<{ code: string }> }

export async function GET(_request: NextRequest, context: RouteContext) {
  await connection()
  try {
    const { code } = await context.params
    const output = await issueStudioMeetTokenUseCase.getPublicRoomInfo(code)
    return NextResponse.json(output, { status: output.isValid ? 200 : 404 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[PublicStudioMeetJoinRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao carregar sala."], null), { status: 500 })
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { code } = await context.params
    const body = (await request.json().catch(() => ({}))) as {
      guestName?: string
      isDesktop?: boolean
    }

    const output = await issueStudioMeetTokenUseCase.issueForGuest({
      code,
      guestName: body.guestName ?? "",
      isDesktop: body.isDesktop,
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[PublicStudioMeetJoinRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao entrar na sala."], null), { status: 500 })
  }
}
