import { leadFilePurgeRepository } from "@/app/api/infra/data/repositories/leadFilePurge/LeadFilePurgeRepository"
import type {
  ILeadFilePurgeRepository,
  LeadFilePurgeItem,
} from "@/app/api/infra/data/repositories/leadFilePurge/ILeadFilePurgeRepository"
import type { ILeadFileStorage } from "@/app/api/infra/data/repositories/leadFilePurge/ILeadFileStorage"
import { leadFileStorage } from "@/app/api/infra/data/repositories/leadFilePurge/SupabaseLeadFileStorage"

export const LEAD_FILE_PURGE_MAX_ATTEMPTS = 10

const MINUTE_MS = 60_000
const LEASE_MS = 5 * MINUTE_MS
const FIRST_RETRY_MS = 5 * MINUTE_MS
const MAX_BACKOFF_MS = 6 * 60 * MINUTE_MS
const DAILY_RETRY_MS = 24 * 60 * MINUTE_MS
const CLAIM_BATCH_SIZE = 100
const DEFAULT_REMOVE_LIMIT = 500
const MAX_ERROR_LENGTH = 500

export type RemovePendingInput = { leadId?: string; limit?: number }
export type RemovePendingResult = { removed: number; failed: number }

/** Espera até a próxima tentativa: dobra a cada falha, até o limite de 10; depois, diária. */
export function nextRetryDelayMs(attemptsAfterFailure: number): number {
  if (attemptsAfterFailure >= LEAD_FILE_PURGE_MAX_ATTEMPTS) return DAILY_RETRY_MS
  return Math.min(FIRST_RETRY_MS * 2 ** (attemptsAfterFailure - 1), MAX_BACKOFF_MS)
}

/** Apaga do Storage os arquivos da fila. Nunca lança: o que falha continua na fila e é registrado. */
export class LeadFilePurgeService {
  constructor(
    private readonly queue: ILeadFilePurgeRepository,
    private readonly storage: ILeadFileStorage,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async removePending(input: RemovePendingInput = {}): Promise<RemovePendingResult> {
    const result: RemovePendingResult = { removed: 0, failed: 0 }
    try {
      let remaining = input.limit ?? DEFAULT_REMOVE_LIMIT
      while (remaining > 0) {
        const now = this.now()
        const batch = await this.queue.claimDue({
          now,
          leaseUntil: new Date(now.getTime() + LEASE_MS),
          limit: Math.min(CLAIM_BATCH_SIZE, remaining),
          leadId: input.leadId,
        })
        if (batch.length === 0) break
        remaining -= batch.length
        await this.removeBatch(batch, result)
      }
    } catch (error) {
      console.error("[LeadFilePurge]", JSON.stringify({ event: "queue_failed", leadId: input.leadId ?? null, errorName: errorName(error), errorCode: "QUEUE_FAILED" }))
    }
    return result
  }

  private async removeBatch(batch: LeadFilePurgeItem[], result: RemovePendingResult): Promise<void> {
    for (const [bucket, items] of groupByBucket(batch)) {
      try {
        await this.storage.remove(bucket, items.map((item) => item.path))
        await this.queue.markRemoved(items.map((item) => item.id))
        result.removed += items.length
      } catch (error) {
        result.failed += items.length
        // A mensagem do provedor pode trazer o caminho: ela sai sem caminho e sem nome do arquivo.
        const message = sanitizedMessage(error, items.map((item) => item.path))
        for (const item of items) await this.scheduleRetry(item, { name: errorName(error), message })
      }
    }
  }

  private async scheduleRetry(item: LeadFilePurgeItem, failure: { name: string; message: string }): Promise<void> {
    const attempts = item.attempts + 1
    const nextAttemptAt = new Date(this.now().getTime() + nextRetryDelayMs(attempts))
    console.error(
      "[LeadFilePurge]",
      JSON.stringify({
        event: attempts >= LEAD_FILE_PURGE_MAX_ATTEMPTS ? "remove_failed_max_attempts" : "remove_failed",
        leadId: item.leadId,
        fileId: item.id,
        attempts,
        nextAttemptAt: nextAttemptAt.toISOString(),
        errorName: failure.name,
        errorCode: "STORAGE_REMOVE_FAILED",
      }),
    )
    try {
      await this.queue.markFailed({ id: item.id, error: failure.message, nextAttemptAt })
    } catch (markError) {
      console.error(
        "[LeadFilePurge]",
        JSON.stringify({ event: "mark_failed_error", fileId: item.id, errorName: errorName(markError), errorCode: "MARK_FAILED_ERROR" }),
      )
    }
  }
}

function groupByBucket(batch: LeadFilePurgeItem[]): Map<string, LeadFilePurgeItem[]> {
  const groups = new Map<string, LeadFilePurgeItem[]>()
  for (const item of batch) groups.set(item.bucket, [...(groups.get(item.bucket) ?? []), item])
  return groups
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError"
}

/** Mensagem do erro sem o caminho dos itens nem o nome original do arquivo. */
function sanitizedMessage(error: unknown, paths: string[]): string {
  let text = error instanceof Error ? error.message : "erro desconhecido"
  for (const path of paths) {
    text = text.split(path).join("[caminho]")
    const fileName = path.slice(path.lastIndexOf("/") + 1)
    if (fileName) text = text.split(fileName).join("[arquivo]")
  }
  return text.slice(0, MAX_ERROR_LENGTH)
}

export const leadFilePurgeService = new LeadFilePurgeService(leadFilePurgeRepository, leadFileStorage)
