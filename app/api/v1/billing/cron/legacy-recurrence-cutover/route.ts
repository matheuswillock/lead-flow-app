import { connection, NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { withCronAudit } from "@/app/api/lib/cron/withCronAudit"
import { getDefaultCronSlackCallback } from "@/app/api/lib/cron/cronSlackCallback"
import { createLegacyRecurrenceCutoverUseCase } from "@/app/api/useCases/providerRenewal/legacyRecurrenceCutoverComposition"

/**
 * Repasse da carteira antiga ao provedor ativo no vencimento do ciclo (decisão 27). Roda antes de
 * `subscription-overdue-transition` e `overdue-reminder`.
 * GET /api/v1/billing/cron/legacy-recurrence-cutover
 * Auth: Authorization: Bearer CRON_SECRET
 */
export async function GET(request: NextRequest) {
  await connection()
  try {
    const cronSecret = process.env.CRON_SECRET
    if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
      return NextResponse.json(new Output(false, [], ["Não autorizado"], null), { status: 401 })
    }
    const output = await withCronAudit(
      { cronKey: "legacy-recurrence-cutover", cronPath: "/api/v1/billing/cron/legacy-recurrence-cutover" },
      () => createLegacyRecurrenceCutoverUseCase().execute(new Date()),
      { onFailure: getDefaultCronSlackCallback() },
    )
    return NextResponse.json(output, { status: output.isValid ? 200 : 500 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[LegacyRecurrenceCutoverCron][GET] Erro:", error)
    return NextResponse.json(new Output(false, [], ["Erro interno no cron legacy-recurrence-cutover"], null), {
      status: 500,
    })
  }
}
