import { NextResponse, type NextRequest, connection } from "next/server"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { processLeadDeletionAlerts } from "@/app/api/useCases/leads/leadDeletionAlerts"
import { withCronAudit } from "@/app/api/lib/cron/withCronAudit"
import { getDefaultCronSlackCallback } from "@/app/api/lib/cron/cronSlackCallback"

/** A cada 5 minutos: envia o alerta de exclusão pendente (e reenvia as falhas que já venceram o retry). */
export async function GET(request: NextRequest) {
  await connection()

  try {
    const cronSecret = process.env.CRON_SECRET
    if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
      return NextResponse.json(new Output(false, [], ["Não autorizado"], null), { status: 401 })
    }

    const output = await withCronAudit(
      { cronKey: "lead-deletion-alerts", cronPath: "/api/v1/leads/cron/lead-deletion-alerts" },
      async () => new Output(true, [], [], await processLeadDeletionAlerts()),
      { onFailure: getDefaultCronSlackCallback() },
    )
    return NextResponse.json(output, { status: output.isValid ? 200 : 500 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[LeadDeletionAlertCronRoute][GET] Erro:", error)
    return NextResponse.json(new Output(false, [], ["Erro interno no cron de alertas de exclusão"], null), { status: 500 })
  }
}
