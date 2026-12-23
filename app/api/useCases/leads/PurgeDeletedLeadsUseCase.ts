import type { PurgeExpiredInput, PurgeExpiredResult } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import { Output } from "@/lib/output"

/** Orçamento da execução do cron: abaixo do limite de tempo da função serverless. */
export const PURGE_DELETED_LEADS_BUDGET_MS = 200_000
const DEFAULT_BATCH_SIZE = 50

export interface ExpiredLeadPurger {
  purgeExpired(input: PurgeExpiredInput): Promise<PurgeExpiredResult>
}

export interface PendingFilePurger {
  removePending(input?: { limit?: number }): Promise<{ removed: number; failed: number }>
}

export type PurgeDeletedLeadsOptions = {
  batchSize?: number
  budgetMs?: number
  now?: () => Date
  /** Relógio em milissegundos, injetável para testar o limite de tempo. */
  clock?: () => number
}

export type PurgeDeletedLeadsResult = {
  purgedLeads: number
  failedLeads: number
  batches: number
  stoppedByTime: boolean
  files: { removed: number; failed: number }
}

type DrainTotals = { purgedLeads: number; failedLeadIds: string[]; batches: number; stoppedByTime: boolean }

/** Purga os leads da lixeira vencidos em lotes e depois apaga os arquivos pendentes. */
export class PurgeDeletedLeadsUseCase {
  private readonly batchSize: number
  private readonly budgetMs: number
  private readonly now: () => Date
  private readonly clock: () => number

  constructor(
    private readonly leads: ExpiredLeadPurger,
    private readonly files: PendingFilePurger,
    options: PurgeDeletedLeadsOptions = {},
  ) {
    this.batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE
    this.budgetMs = options.budgetMs ?? PURGE_DELETED_LEADS_BUDGET_MS
    this.now = options.now ?? (() => new Date())
    this.clock = options.clock ?? (() => Date.now())
  }

  async run(): Promise<Output> {
    let totals: DrainTotals
    try {
      totals = await this.drainExpired()
    } catch (error) {
      console.error("[LeadPurge]", JSON.stringify({ event: "run_failed", errorName: error instanceof Error ? error.name : "unknown" }))
      return new Output(false, [], ["Falha ao purgar leads expirados"], null)
    }

    const files = await this.files.removePending()
    const failedLeads = totals.failedLeadIds.length
    const result: PurgeDeletedLeadsResult = {
      purgedLeads: totals.purgedLeads,
      failedLeads,
      batches: totals.batches,
      stoppedByTime: totals.stoppedByTime,
      files,
    }

    console.info("[LeadPurge]", JSON.stringify({ event: "run_finished", ...result }))
    if (failedLeads > 0) {
      console.error("[LeadPurge]", JSON.stringify({ event: "purge_failed", leadIds: totals.failedLeadIds }))
      return new Output(false, [], [`${failedLeads} lead(s) não foram purgados`], result)
    }
    return new Output(true, [`${totals.purgedLeads} lead(s) purgado(s); ${files.removed} arquivo(s) removido(s)`], [], result)
  }

  /** Cada lote exclui os ids já tentados: um lead que falha não volta no lote seguinte. */
  private async drainExpired(): Promise<DrainTotals> {
    const started = this.clock()
    const attempted = new Set<string>()
    const totals: DrainTotals = { purgedLeads: 0, failedLeadIds: [], batches: 0, stoppedByTime: false }

    for (;;) {
      if (this.clock() - started >= this.budgetMs) {
        totals.stoppedByTime = true
        return totals
      }
      const batch = await this.leads.purgeExpired({
        now: this.now(),
        limit: this.batchSize,
        excludeIds: [...attempted],
      })
      const handled = batch.purged.length + batch.failed.length
      if (handled === 0) return totals

      totals.batches += 1
      totals.purgedLeads += batch.purged.length
      for (const item of batch.failed) totals.failedLeadIds.push(item.id)
      for (const item of [...batch.purged, ...batch.failed]) attempted.add(item.id)
    }
  }
}
