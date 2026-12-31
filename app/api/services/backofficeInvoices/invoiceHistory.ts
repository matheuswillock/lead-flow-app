import type { ProviderAttemptRow } from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/IBackofficeClientInvoicesRepository"
import { listProofUrls } from "@/lib/billing/external-payment"
import type { ClientInvoiceStatus, InvoiceRecord, KnownAttempt } from "./clientInvoice"
import type { InvoiceNotification } from "./InvoiceNotificationSource"
import { billingTypeOf, expirationOf } from "./localPayment"

export type InvoiceHistoryEvent =
  | ({ readonly kind: "attempt" } & Omit<KnownAttempt, "ownerId">)
  | ({ readonly kind: "notification" } & InvoiceNotification)
  | {
      readonly kind: "external_payment"
      readonly id: string
      readonly occurredAt: string
      readonly reference: string
      readonly proofUrls: readonly string[]
    }

const ATTEMPT_STATUS: Record<string, ClientInvoiceStatus> = {
  CREATED: "UPCOMING",
  PENDING: "UPCOMING",
  CONFIRMED: "PAID",
  FAILED: "REFUSED",
  REFUNDED: "REFUNDED",
  DISPUTED: "IN_REVIEW",
  EXPIRED: "EXPIRED",
  CANCELED: "CANCELED",
  UNKNOWN: "UNKNOWN",
}

function attemptStatus(attempt: ProviderAttemptRow, now: Date): ClientInvoiceStatus {
  const status = ATTEMPT_STATUS[attempt.status] ?? "UNKNOWN"
  const expiresAt = expirationOf(attempt.paymentInstructions)
  return status === "UPCOMING" && expiresAt && expiresAt <= now ? "EXPIRED" : status
}

function toEvent(attempt: ProviderAttemptRow, amount: number, now: Date): InvoiceHistoryEvent {
  return {
    kind: "attempt",
    id: attempt.id,
    provider: attempt.provider,
    method: billingTypeOf(attempt.paymentInstructions),
    status: attemptStatus(attempt, now),
    amount,
    failureReason: attempt.unknownReason,
    externalId: attempt.externalId,
    occurredAt: attempt.createdAt.toISOString(),
  }
}

/**
 * O registro local sabe o desfecho e o motivo da falha; a sessão do provedor sabe quantas vezes se
 * tentou. Cada registro local descreve a última tentativa da sessão dele, e as anteriores entram à parte.
 */
function attemptEvents(
  record: InvoiceRecord,
  providerAttempts: readonly ProviderAttemptRow[],
  now: Date
): InvoiceHistoryEvent[] {
  const described = new Set<string>()
  const known = record.attempts.map(({ ownerId, ...attempt }): InvoiceHistoryEvent => {
    const latest = providerAttempts.filter((item) => ownerId !== null && item.ownerId === ownerId).at(-1)
    if (latest) described.add(latest.id)
    return { kind: "attempt", ...attempt, externalId: attempt.externalId ?? latest?.externalId ?? null }
  })
  return [
    ...known,
    ...providerAttempts
      .filter((attempt) => !described.has(attempt.id))
      .map((attempt) => toEvent(attempt, record.invoice.value, now)),
  ]
}

/** Tentativas, avisos e baixa da fatura numa linha do tempo só, do mais recente ao mais antigo. */
export function buildInvoiceHistory(input: {
  readonly record: InvoiceRecord
  readonly providerAttempts: readonly ProviderAttemptRow[]
  readonly notifications: readonly InvoiceNotification[]
  readonly now: Date
}): InvoiceHistoryEvent[] {
  const { externalPayment } = input.record.invoice
  const events: InvoiceHistoryEvent[] = [
    ...attemptEvents(input.record, input.providerAttempts, input.now),
    ...input.notifications.map((notification): InvoiceHistoryEvent => ({ kind: "notification", ...notification })),
  ]
  if (externalPayment) {
    events.push({
      kind: "external_payment",
      id: `external-payment:${input.record.invoice.id}`,
      occurredAt: externalPayment.paidAt,
      reference: externalPayment.reference,
      proofUrls: listProofUrls(externalPayment),
    })
  }
  return events.sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
}
