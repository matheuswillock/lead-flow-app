import { NextResponse, type NextRequest, connection } from "next/server"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { purgeDeletedLeadsUseCase } from "@/app/api/useCases/leads/purgeDeletedLeadsComposition"
import { withCronAudit } from "@/app/api/lib/cron/withCronAudit"
import { getDefaultCronSlackCallback } from "@/app/api/lib/cron/cronSlackCallback"

const CRON_PATH = "/api/v1/leads/cron/purge-deleted-leads"

/** Diário: apaga de vez os leads da lixeira com 30 dias e remove os arquivos pendentes do Storage. */
export async function GET(request: NextRequest) {
  await connection()

  try {
    const cronSecret = process.env.CRON_SECRET
    if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
      return NextResponse.json(new Output(false, [], ["Não autorizado"], null), { status: 401 })
    }

    const output = await withCronAudit(
      { cronKey: "purge-deleted-leads", cronPath: CRON_PATH },
      () => purgeDeletedLeadsUseCase.run(),
      { onFailure: getDefaultCronSlackCallback() },
    )
    return NextResponse.json(output, { status: output.isValid ? 200 : 500 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[PurgeDeletedLeadsCronRoute][GET] Erro:", error)
    return NextResponse.json(new Output(false, [], ["Erro interno no cron de purga"], null), { status: 500 })
  }
}
