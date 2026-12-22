import { escapeHtml } from "@/lib/email/escape-html"
import { LEAD_RETENTION_DAYS } from "@/lib/leads/lead-deletion-policy"
import { buildLeadDeletionReport, type LeadDeletionSnapshotRow } from "@/lib/leads/lead-deletion-report"

export interface LeadDeletionAlertDeliveryPort {
  claimPending(input: { now: Date; limit: number; burstId?: string }): Promise<ClaimedLeadDeletionAlert[]>
  markSent(input: { deliveryId: string; providerMessageId: string | null; sentAt: Date }): Promise<void>
  /** `nextAttemptAt` nulo quando as tentativas se esgotaram. */
  markFailed(input: { deliveryId: string; error: string; nextAttemptAt: Date | null }): Promise<void>
}

export type ClaimedLeadDeletionAlert = {
  deliveryId: string
  burstId: string
  teamId: string
  teamName: string
  recipientEmail: string
  recipientName: string | null
  /** Já inclui a tentativa atual. */
  attempts: number
  actorNames: string[]
  rows: LeadDeletionSnapshotRow[]
}

export interface LeadDeletionAlertEmailPort {
  sendEmail(options: {
    to: string
    subject: string
    html: string
    attachments: { filename: string; content: Buffer | string }[]
    idempotencyKey: string
  }): Promise<{ success: boolean; messageId?: string; error?: string }>
}

export const LEAD_DELETION_ALERT_MAX_ATTEMPTS = 5

const DEFAULT_CLAIM_LIMIT = 20
const RETRY_BASE_MS = 5 * 60_000
const MAX_STORED_ERROR_LENGTH = 500
const LOG_TAG = "[LeadDeletionAlert]"
const EMAIL_PATTERN = /[^\s@<>"'()]+@[^\s@<>"'()]+/g

type AlertEvent = "attempt" | "sent" | "failed"
type Failure = { code: string; message: string }

export class LeadDeletionAlertService {
  constructor(
    private readonly deliveries: LeadDeletionAlertDeliveryPort,
    private readonly email: LeadDeletionAlertEmailPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async processPending(input: { burstId?: string; limit?: number } = {}): Promise<{ sent: number; failed: number }> {
    const claimed = await this.deliveries.claimPending({
      now: this.now(),
      limit: input.limit ?? DEFAULT_CLAIM_LIMIT,
      burstId: input.burstId,
    })

    const totals = { sent: 0, failed: 0 }
    for (const alert of claimed) {
      const outcome = await this.deliverIsolated(alert)
      totals[outcome] += 1
    }
    return totals
  }

  /** Uma falha inesperada em um destinatário não interrompe os demais. */
  private async deliverIsolated(alert: ClaimedLeadDeletionAlert): Promise<"sent" | "failed"> {
    try {
      return await this.deliver(alert)
    } catch {
      return this.fail(alert, { code: "UNEXPECTED_ERROR", message: "Falha inesperada no envio" })
    }
  }

  private async deliver(alert: ClaimedLeadDeletionAlert): Promise<"sent" | "failed"> {
    logAlert("info", "attempt", alert, { attempts: alert.attempts })

    let outcome: { success: boolean; messageId?: string; error?: string }
    try {
      outcome = await this.email.sendEmail(buildAlertEmail(alert))
    } catch (error) {
      return this.fail(alert, { code: "EMAIL_PROVIDER_EXCEPTION", message: errorMessage(error) })
    }

    if (!outcome.success) {
      return this.fail(alert, { code: "EMAIL_PROVIDER_REJECTED", message: outcome.error ?? "Falha desconhecida" })
    }

    await this.recordSent(alert, outcome.messageId ?? null)
    return "sent"
  }

  /** O e-mail já saiu: se a gravação falhar, só registra o erro; não vira falha de envio. */
  private async recordSent(alert: ClaimedLeadDeletionAlert, providerMessageId: string | null): Promise<void> {
    try {
      await this.deliveries.markSent({
        deliveryId: alert.deliveryId,
        providerMessageId,
        sentAt: this.now(),
      })
      logAlert("info", "sent", alert)
    } catch {
      logAlert("error", "sent", alert, { stage: "markSent", code: "PERSIST_FAILED" })
    }
  }

  private async fail(alert: ClaimedLeadDeletionAlert, failure: Failure): Promise<"failed"> {
    logAlert("error", "failed", alert, { code: failure.code })

    try {
      await this.deliveries.markFailed({
        deliveryId: alert.deliveryId,
        error: sanitizeProviderMessage(failure.message),
        nextAttemptAt: this.nextAttemptAt(alert.attempts),
      })
    } catch {
      logAlert("error", "failed", alert, { stage: "markFailed", code: "PERSIST_FAILED" })
    }
    return "failed"
  }

  private nextAttemptAt(attempts: number): Date | null {
    if (attempts >= LEAD_DELETION_ALERT_MAX_ATTEMPTS) return null
    const delayMs = RETRY_BASE_MS * 2 ** (attempts - 1)
    return new Date(this.now().getTime() + delayMs)
  }
}

function buildAlertEmail(alert: ClaimedLeadDeletionAlert) {
  return {
    to: alert.recipientEmail,
    subject: `Série de exclusões de leads no time ${alert.teamName}`,
    html: alertHtml(alert),
    attachments: [
      {
        filename: `leads-excluidos-${alert.burstId}.xlsx`,
        content: buildLeadDeletionReport(alert.rows),
      },
    ],
    idempotencyKey: `lead-deletion-alert:${alert.burstId}:${alert.deliveryId}`,
  }
}

function alertHtml(alert: ClaimedLeadDeletionAlert): string {
  const greeting = alert.recipientName ? `Olá, ${escapeHtml(alert.recipientName)}.` : "Olá."
  const authors = alert.actorNames.map((name) => escapeHtml(name)).join(", ") || "não identificado"

  return `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#1C1B22;line-height:1.6">
    <p>${greeting}</p>
    <p>Houve uma série de exclusões de leads no time <strong>${escapeHtml(alert.teamName)}</strong>.</p>
    <p>Quem excluiu: ${authors}.</p>
    <p>Leads excluídos listados na planilha em anexo: ${alert.rows.length}.</p>
    <p>Os leads excluídos ficam recuperáveis por ${LEAD_RETENTION_DAYS} dias na página Leads excluídos ou pelo suporte do Corretor Studio.</p>
    <p>Itens do tipo "Exclusão definitiva" não podem ser recuperados.</p>
  </div>`
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Exceção no provedor de e-mail"
}

/** Mensagens do provedor podem trazer e-mails: mascara e limita o tamanho antes de gravar. */
function sanitizeProviderMessage(message: string): string {
  const masked = message.replace(EMAIL_PATTERN, maskEmail)
  return masked.slice(0, MAX_STORED_ERROR_LENGTH)
}

function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@")
  return `${local.charAt(0)}***@${domain}`
}

/** Logs só com IDs, contagens e códigos genéricos: nunca nome, e-mail ou telefone. */
function logAlert(
  level: "info" | "error",
  event: AlertEvent,
  alert: ClaimedLeadDeletionAlert,
  extra: Record<string, unknown> = {},
): void {
  const payload = JSON.stringify({
    event,
    burstId: alert.burstId,
    teamId: alert.teamId,
    deliveryId: alert.deliveryId,
    ...extra,
  })
  if (level === "info") {
    console.info(LOG_TAG, payload)
    return
  }
  console.error(LOG_TAG, payload)
}
