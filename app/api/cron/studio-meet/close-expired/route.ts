import { NextResponse, type NextRequest, connection } from "next/server"
import { getDefaultCronSlackCallback } from "@/app/api/lib/cron/cronSlackCallback"
import { withCronAudit } from "@/app/api/lib/cron/withCronAudit"
import { studioMeetRoomsUseCase } from "@/app/api/useCases/studioMeet/StudioMeetComposition"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { Output } from "@/lib/output"

export const maxDuration = 60

async function handleCloseExpired(request: NextRequest) {
  await connection()
  try {
    const cronSecret = process.env.CRON_SECRET
    if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
      return NextResponse.json(new Output(false, [], ["Não autorizado"], null), { status: 401 })
    }

    const result = await withCronAudit(
      {
        cronKey: "studio-meet-close-expired",
        cronPath: "/api/cron/studio-meet/close-expired",
      },
      () => studioMeetRoomsUseCase.closeExpiredRooms(),
      { onFailure: getDefaultCronSlackCallback() },
    )

    return NextResponse.json(result, { status: result.isValid ? 200 : 500 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[StudioMeetCloseExpiredCronRoute]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao encerrar salas expiradas."], null), {
      status: 500,
    })
  }
}

export async function GET(request: NextRequest) {
  return handleCloseExpired(request)
}

export async function POST(request: NextRequest) {
  return handleCloseExpired(request)
}
