import { formatIntimezone } from "@/lib/dates"
import type { LocalPaymentAttemptRow } from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/IBackofficeClientInvoicesRepository"
import type { ClientInvoiceBillingType, ClientInvoiceStatus, KnownAttempt } from "./clientInvoice"

export const dateKey = (date: Date, timezone: string) => formatIntimezone(date, "yyyy-MM-dd", timezone)

function readInstructions(value: unknown): { method?: unknown; expiresAt?: unknown } {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {}
}

/** Instruções gravadas com a cobrança: cartão guarda só o método; PIX guarda o QR com a validade. */
export function billingTypeOf(paymentInstructions: unknown): ClientInvoiceBillingType {
  const { method, expiresAt } = readInstructions(paymentInstructions)
  if (method === "CARD") return "CREDIT_CARD"
  return method === "PIX" || expiresAt ? "PIX" : "UNDEFINED"
}

export function expirationOf(paymentInstructions: unknown): Date | null {
  const { expiresAt } = readInstructions(paymentInstructions)
  if (typeof expiresAt !== "string") return null
  const parsed = new Date(expiresAt)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const LOCAL_STATUS: Record<string, ClientInvoiceStatus> = {
  completed: "PAID",
  confirmed: "PAID",
  failed: "REFUSED",
  superseded: "CANCELED",
  review: "IN_REVIEW",
}

/** Pagamento pendente com PIX vencido já não pode ser pago: aparece como expirado. */
export function localPaymentStatus(
  payment: Pick<LocalPaymentAttemptRow, "status" | "paymentInstructions">,
  now: Date
): ClientInvoiceStatus {
  if (payment.status !== "pending") return LOCAL_STATUS[payment.status] ?? "UNKNOWN"
  const expiresAt = expirationOf(payment.paymentInstructions)
  return expiresAt && expiresAt <= now ? "EXPIRED" : "UPCOMING"
}

/** `ownerId` da sessão no provedor é o id do próprio pagamento local. */
export function toKnownAttempt(payment: LocalPaymentAttemptRow, now: Date): KnownAttempt {
  return {
    id: payment.id,
    ownerId: payment.id,
    provider: payment.provider,
    method: billingTypeOf(payment.paymentInstructions),
    status: localPaymentStatus(payment, now),
    amount: payment.amountCents / 100,
    failureReason: payment.failureReason,
    externalId: payment.providerExternalId,
    occurredAt: payment.createdAt.toISOString(),
  }
}

export const uniqueTexts = (values: ReadonlyArray<string | null | undefined>): string[] => [
  ...new Set(values.filter((value): value is string => Boolean(value))),
]
