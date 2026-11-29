import { NextResponse, type NextRequest, connection } from "next/server"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { withCronAudit } from "@/app/api/lib/cron/withCronAudit"
import { getDefaultCronSlackCallback } from "@/app/api/lib/cron/cronSlackCallback"
import { backofficeEventNotifierUseCase } from "@/app/api/useCases/backofficeEventNotifier/BackofficeEventNotifierUseCase"

export async function GET(request: NextRequest) {
  await connection()

  try {
    const authHeader = request.headers.get("authorization")
    const cronSecret = process.env.CRON_SECRET
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(new Output(false, [], ["Não autorizado"], null), { status: 401 })
    }

    const output = await withCronAudit(
      {
        cronKey: "backoffice-event-notifier",
        cronPath: "/api/v1/notifications/cron/backoffice-event-notifier",
      },
      () => backofficeEventNotifierUseCase.dispatchPending(25),
      {
        onFailure: getDefaultCronSlackCallback(),
      }
    )

    return NextResponse.json(output, { status: output.isValid ? 200 : 500 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeEventNotifierCronRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro interno no cron do notificador de eventos"], null),
      { status: 500 }
    )
  }
}
