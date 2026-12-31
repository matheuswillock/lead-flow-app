/**
 * Trava de exclusão em massa de leads por time. Função pura: o instante atual
 * entra sempre por parâmetro e o estado recebido nunca é alterado.
 */

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS
const SAO_PAULO_TIME_ZONE = "America/Sao_Paulo"

export const LEAD_DELETION_BURST_LIMIT = 5
export const LEAD_DELETION_WINDOW_MS = 5 * MINUTE_MS
export const LEAD_DELETION_PAUSE_MS = 15 * MINUTE_MS
export const LEAD_DELETION_ALERT_SERIES = 3
/** Uma série abre até este tempo após o fim da pausa anterior e ainda conta como seguida. */
export const LEAD_DELETION_SERIES_RESET_MS = 60 * MINUTE_MS
export const LEAD_RETENTION_DAYS = 30

export type LeadDeletionGuardState = {
  recentDeletionTimes: Date[]
  /** Mantido mesmo depois de vencido: a continuidade da série depende dele. */
  pausedUntil: Date | null
  consecutiveSeries: number
}

export type LeadDeletionDecision =
  | { status: "paused"; pausedUntil: Date; retryAfterSeconds: number }
  | { status: "allowed"; opensSeries: false; next: LeadDeletionGuardState }
  | {
      status: "allowed"
      opensSeries: true
      seriesNumber: number
      sendAlertEmail: boolean
      next: LeadDeletionGuardState
    }

const SAO_PAULO_DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: SAO_PAULO_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
})

export function evaluateLeadDeletion(
  state: LeadDeletionGuardState,
  now: Date,
): LeadDeletionDecision {
  const activePause = findActivePause(state, now)
  if (activePause) {
    return {
      status: "paused",
      pausedUntil: new Date(activePause.getTime()),
      retryAfterSeconds: Math.ceil((activePause.getTime() - now.getTime()) / 1000),
    }
  }

  const recent = deletionsInWindow(state.recentDeletionTimes, now)
  if (recent.length + 1 < LEAD_DELETION_BURST_LIMIT) {
    return {
      status: "allowed",
      opensSeries: false,
      next: {
        recentDeletionTimes: [...recent, new Date(now.getTime())],
        pausedUntil: copyDate(state.pausedUntil),
        consecutiveSeries: state.consecutiveSeries,
      },
    }
  }

  return openSeries(state, now)
}

export function computePurgeAfter(deletedAt: Date): Date {
  return new Date(deletedAt.getTime() + LEAD_RETENTION_DAYS * DAY_MS)
}

/** Dias de calendário em America/Sao_Paulo; 0 = expira hoje; nunca negativo. */
export function daysUntilPurge(purgeAfter: Date, now: Date): number {
  const days = saoPauloDayNumber(purgeAfter) - saoPauloDayNumber(now)
  return Math.max(0, days)
}

function findActivePause(state: LeadDeletionGuardState, now: Date): Date | null {
  if (state.pausedUntil && state.pausedUntil.getTime() > now.getTime()) {
    return state.pausedUntil
  }
  return null
}

function deletionsInWindow(times: Date[], now: Date): Date[] {
  return times.filter((time) => now.getTime() - time.getTime() <= LEAD_DELETION_WINDOW_MS)
}

function openSeries(state: LeadDeletionGuardState, now: Date): LeadDeletionDecision {
  const seriesNumber = continuesPreviousSeries(state, now) ? state.consecutiveSeries + 1 : 1
  const closesAlertCycle = seriesNumber >= LEAD_DELETION_ALERT_SERIES

  return {
    status: "allowed",
    opensSeries: true,
    seriesNumber,
    sendAlertEmail: seriesNumber === LEAD_DELETION_ALERT_SERIES,
    next: {
      recentDeletionTimes: [],
      pausedUntil: new Date(now.getTime() + LEAD_DELETION_PAUSE_MS),
      consecutiveSeries: closesAlertCycle ? 0 : seriesNumber,
    },
  }
}

function continuesPreviousSeries(state: LeadDeletionGuardState, now: Date): boolean {
  if (!state.pausedUntil) return false
  return now.getTime() - state.pausedUntil.getTime() <= LEAD_DELETION_SERIES_RESET_MS
}

function copyDate(value: Date | null): Date | null {
  return value ? new Date(value.getTime()) : null
}

function saoPauloDayNumber(instant: Date): number {
  const parts = SAO_PAULO_DAY_FORMAT.formatToParts(instant)
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value)

  return Math.round(Date.UTC(read("year"), read("month") - 1, read("day")) / DAY_MS)
}
