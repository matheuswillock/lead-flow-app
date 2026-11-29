import { readInstallmentLedger } from "@/lib/backoffice-adhesions/installment-ledger"
import { parseChangeOrderExternalReference } from "@/lib/billing/change-order-external-reference"
import { readExternalPaymentRecord, type ExternalPaymentRecord } from "@/lib/billing/external-payment"
import { parsePlatformPurchaseExternalReference } from "@/lib/billing/platform-purchase-external-reference"
import { parsePendingActionInvoiceId } from "./invoiceClassification"

/** Origem local de uma cobrança do Asaas — define onde a baixa externa é gravada. */
export type ExternalPaymentOrigin =
  | "pending_action"
  | "platform_purchase"
  | "change_order"
  | "adhesion_installment"

export type ResolvedExternalPaymentOrigin = {
  origin: ExternalPaymentOrigin
  /** Id da ação pendente, compra, ordem ou adesão (parcela) dona da cobrança. */
  ownerId: string | null
}

/**
 * Descobre a que registro local uma cobrança do Asaas pertence. Cobranças sem registro próprio
 * (ex.: renovações recorrentes da assinatura) devolvem `null`: não há onde gravar a baixa.
 */
export function resolveExternalPaymentOrigin(input: {
  externalReference?: string | null
  paymentId?: string | null
  adhesions: Array<{ id: string; installmentLedger: unknown }>
}): ResolvedExternalPaymentOrigin | null {
  const reference = input.externalReference ?? ""

  const pendingActionId = parsePendingActionInvoiceId(reference)
  if (pendingActionId) return { origin: "pending_action", ownerId: pendingActionId }

  const purchaseId = parsePlatformPurchaseExternalReference(reference)
  if (purchaseId) return { origin: "platform_purchase", ownerId: purchaseId }

  const orderId = parseChangeOrderExternalReference(reference)
  if (orderId) return { origin: "change_order", ownerId: orderId }

  if (input.paymentId) {
    const adhesion = input.adhesions.find((item) =>
      readInstallmentLedger(item.installmentLedger).some(
        (entry) => entry.asaasPaymentId === input.paymentId
      )
    )
    if (adhesion) return { origin: "adhesion_installment", ownerId: adhesion.id }
  }

  return null
}

const EXTERNAL_PAYMENT_INVOICE_PREFIX = "external-payment:"

export type ExternalPaymentInvoiceKind = "platform-purchase" | "change-order"

export function buildExternalPaymentInvoiceId(kind: ExternalPaymentInvoiceKind, ownerId: string): string {
  return `${EXTERNAL_PAYMENT_INVOICE_PREFIX}${kind}:${ownerId}`
}

export function parseExternalPaymentInvoiceId(
  invoiceId: string
): { kind: ExternalPaymentInvoiceKind; ownerId: string } | null {
  if (!invoiceId.startsWith(EXTERNAL_PAYMENT_INVOICE_PREFIX)) return null
  const [kind, ...rest] = invoiceId.slice(EXTERNAL_PAYMENT_INVOICE_PREFIX.length).split(":")
  const ownerId = rest.join(":")
  if ((kind !== "platform-purchase" && kind !== "change-order") || !ownerId) return null
  return { kind, ownerId }
}

/** Fatura já regularizada por baixa externa e mantida num registro local (a cobrança do Asaas foi cancelada). */
export type ExternalPaymentInvoiceRow = {
  id: string
  invoiceIdDisplay: string
  invoiceName: string
  invoiceKind: "subscription" | "other"
  source: "external_payment"
  status: "CONFIRMED"
  statusGroup: "paid"
  value: number
  dateCreated: string | null
  dueDate: string | null
  paymentDate: string
  description: string
  billingType: "EXTERNAL"
  invoiceUrl: null
  bankSlipUrl: null
  invoiceNumber: null
  checkoutUrl: null
  pendingActionId: null
  sortDate: number
  externalPayment: ExternalPaymentRecord
}

function buildRow(input: {
  id: string
  invoiceKind: "subscription" | "other"
  invoiceName: string
  description: string
  value: number
  createdAt: Date
  externalPayment: ExternalPaymentRecord
}): ExternalPaymentInvoiceRow {
  const createdDate = input.createdAt.toISOString().slice(0, 10)
  const paidTime = new Date(input.externalPayment.paidAt).getTime()
  return {
    id: input.id,
    invoiceIdDisplay: input.id,
    invoiceName: input.invoiceName,
    invoiceKind: input.invoiceKind,
    source: "external_payment",
    status: "CONFIRMED",
    statusGroup: "paid",
    value: input.value,
    dateCreated: createdDate,
    dueDate: createdDate,
    paymentDate: input.externalPayment.paidAt,
    description: input.description,
    billingType: "EXTERNAL",
    invoiceUrl: null,
    bankSlipUrl: null,
    invoiceNumber: null,
    checkoutUrl: null,
    pendingActionId: null,
    sortDate: Number.isFinite(paidTime) ? paidTime : input.createdAt.getTime(),
    externalPayment: input.externalPayment,
  }
}

export function buildPlatformPurchaseExternalPaymentRow(purchase: {
  id: string
  status: string
  amount: { toString(): string } | number | string
  description: string | null
  productSlug: string
  metadata: unknown
  createdAt: Date
}): ExternalPaymentInvoiceRow | null {
  const meta = purchase.metadata
  const externalPayment = readExternalPaymentRecord(
    meta && typeof meta === "object" && !Array.isArray(meta)
      ? (meta as Record<string, unknown>).externalPayment
      : null
  )
  if (purchase.status !== "paid" || !externalPayment) return null
  return buildRow({
    id: buildExternalPaymentInvoiceId("platform-purchase", purchase.id),
    invoiceKind: "other",
    invoiceName: "Cobrança",
    description: purchase.description?.trim() || `Compra ${purchase.productSlug} (paga externamente)`,
    value: Number(purchase.amount.toString()),
    createdAt: purchase.createdAt,
    externalPayment,
  })
}

/** Linhas das compras e ordens regularizadas por baixa externa; registros sem baixa registrada são ignorados. */
export function buildExternalPaymentRows(input: {
  purchases: Parameters<typeof buildPlatformPurchaseExternalPaymentRow>[0][]
  orderEvents: Parameters<typeof buildChangeOrderExternalPaymentRow>[0][]
}): ExternalPaymentInvoiceRow[] {
  return [
    ...input.purchases.map(buildPlatformPurchaseExternalPaymentRow),
    ...input.orderEvents.map(buildChangeOrderExternalPaymentRow),
  ].filter((row): row is ExternalPaymentInvoiceRow => row !== null)
}

export function buildChangeOrderExternalPaymentRow(event: {
  changeOrderId: string
  targetProductName: string
  chargeAmount: number
  payload: unknown
  createdAt: Date
}): ExternalPaymentInvoiceRow | null {
  const payload = event.payload
  const externalPayment = readExternalPaymentRecord(
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>).externalPayment
      : null
  )
  if (!externalPayment) return null
  return buildRow({
    id: buildExternalPaymentInvoiceId("change-order", event.changeOrderId),
    invoiceKind: "subscription",
    invoiceName: "Assinatura",
    description: `Alteração de assinatura para ${event.targetProductName} (paga externamente)`,
    value: event.chargeAmount,
    createdAt: event.createdAt,
    externalPayment,
  })
}
