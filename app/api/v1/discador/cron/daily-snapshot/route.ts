import { NextResponse, type NextRequest, connection } from "next/server"
import { withCronAudit } from "@/app/api/lib/cron/withCronAudit"
import { getDefaultCronSlackCallback } from "@/app/api/lib/cron/cronSlackCallback"
import { dialerSgsAnalyticsUseCase } from "@/app/api/useCases/dialer/DialerSgsAnalyticsUseCase"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { Output } from "@/lib/output"

export const maxDuration = 60

export async function GET(request: NextRequest) {
  await connection()

  try {
    const authHeader = request.headers.get("authorization")
    const cronSecret = process.env.CRON_SECRET
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(new Output(false, [], ["Não autorizado"], null), { status: 401 })
    }

    const result = await withCronAudit(
      {
        cronKey: "dialer-daily-snapshot",
        cronPath: "/api/v1/discador/cron/daily-snapshot",
      },
      async () => dialerSgsAnalyticsUseCase.syncDailySnapshots(new Date()),
      {
        onFailure: getDefaultCronSlackCallback(),
      },
    )

    return NextResponse.json(result, { status: result.isValid ? 200 : 500 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerDailySnapshotCronRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro interno no cron de snapshot da discadora."], null),
      { status: 500 },
    )
  }
}
