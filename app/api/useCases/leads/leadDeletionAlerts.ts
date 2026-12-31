import { after } from "next/server"
import { createLeadDeletionAlertDeliveryRepository } from "@/app/api/infra/data/repositories/leadDeletionAlert/LeadDeletionAlertDeliveryRepository"
import {
  LeadDeletionAlertEmailAdapter,
} from "@/app/api/infra/data/repositories/leadDeletionAlert/LeadDeletionAlertEmailAdapter"
import { isLeadDeletionPaused } from "@/app/api/useCases/leads/ILeadUseCase"
import type { LeadDeletionAlertEmailPort } from "@/app/api/infra/data/repositories/leadDeletionAlert/ILeadDeletionAlert"
import {
  LEAD_DELETION_ALERT_MAX_ATTEMPTS,
  LeadDeletionAlertService,
} from "@/app/api/services/leads/LeadDeletionAlertService"

const LOG_TAG = "[LeadDeletionAlert]"

type OpenedSeries = { burstId: string; seriesNumber: number; pausedUntil: Date; sendAlertEmail: boolean }

export function createLeadDeletionAlertService(email: LeadDeletionAlertEmailPort, now?: () => Date) {
  const deliveries = createLeadDeletionAlertDeliveryRepository({ maxAttempts: LEAD_DELETION_ALERT_MAX_ATTEMPTS })
  return new LeadDeletionAlertService(deliveries, email, now)
}

/** Usado pelo cron (a cada 5 min) e pelo disparo após a exclusão. Nunca lança erro. */
export async function processLeadDeletionAlerts(input: { burstId?: string; limit?: number } = {}) {
  try {
    return await createLeadDeletionAlertService(new LeadDeletionAlertEmailAdapter()).processPending(input)
  } catch (error) {
    console.error(LOG_TAG, JSON.stringify({ event: "failed", burstId: input.burstId ?? null, code: "PROCESS_FAILED", errorName: errorName(error) }))
    return { sent: 0, failed: 0 }
  }
}

/**
 * Chamado pelas rotas de exclusão depois da resposta. Registra pausa e série aberta (só IDs) e, na
 * 3ª série, agenda o envio com `after()`. Sem request scope o envio fica com o cron, sem derrubar a resposta.
 */
export function handleLeadDeletionOutcome(input: { teamId: string; result: unknown }): void {
  try {
    if (isLeadDeletionPaused(input.result)) {
      console.info(LOG_TAG, JSON.stringify({ event: "paused", teamId: input.teamId, pausedUntil: input.result.pausedUntil }))
      return
    }

    const series = openedSeriesOf(input.result)
    if (!series) return

    console.info(
      LOG_TAG,
      JSON.stringify({
        event: "series_opened",
        burstId: series.burstId,
        teamId: input.teamId,
        seriesNumber: series.seriesNumber,
        pausedUntil: series.pausedUntil,
      }),
    )
    if (series.sendAlertEmail) scheduleAlertDispatch(series.burstId)
  } catch (error) {
    console.error(LOG_TAG, JSON.stringify({ event: "failed", teamId: input.teamId, code: "OUTCOME_HANDLING_FAILED", errorName: errorName(error) }))
  }
}

function scheduleAlertDispatch(burstId: string): void {
  try {
    after(() => processLeadDeletionAlerts({ burstId }))
  } catch {
    console.info(LOG_TAG, JSON.stringify({ event: "dispatch_deferred", burstId, reason: "after_unavailable" }))
  }
}

function openedSeriesOf(result: unknown): OpenedSeries | null {
  if (typeof result !== "object" || result === null) return null
  const series = (result as { series?: unknown }).series
  if (typeof series !== "object" || series === null) return null
  const candidate = series as Partial<OpenedSeries>
  if (typeof candidate.burstId !== "string" || typeof candidate.seriesNumber !== "number") return null
  return candidate as OpenedSeries
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "unknown"
}
