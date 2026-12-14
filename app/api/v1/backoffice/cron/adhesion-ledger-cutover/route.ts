import { connection, NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { withCronAudit } from "@/app/api/lib/cron/withCronAudit"
import { getDefaultCronSlackCallback } from "@/app/api/lib/cron/cronSlackCallback"
import { createAdhesionLedgerCutoverUseCase } from "@/app/api/useCases/backofficeAdhesion/AdhesionLedgerCutoverUseCase"

/**
 * Corte diário no vencimento: encerra no provider de origem as cobranças de adesão que venceram, para
 * a parcela ser paga pelo provider ativo no checkout interno.
 * GET /api/v1/backoffice/cron/adhesion-ledger-cutover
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
      { cronKey: "adhesion-ledger-cutover", cronPath: "/api/v1/backoffice/cron/adhesion-ledger-cutover" },
      () => createAdhesionLedgerCutoverUseCase().execute(new Date()),
      { onFailure: getDefaultCronSlackCallback() }
    )
    return NextResponse.json(output, { status: output.isValid ? 200 : 500 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[AdhesionLedgerCutoverCron][GET] Erro:", error)
    return NextResponse.json(new Output(false, [], ["Erro interno no corte das parcelas de adesão"], null), {
      status: 500,
    })
  }
}
