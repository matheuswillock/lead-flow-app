import { buildExternalPaymentInvoiceId } from "@/app/api/shared/billing/externalPaymentInvoice"
import { readExternalPaymentRecord, type ExternalPaymentRecord } from "@/lib/billing/external-payment"
import { PAYMENT_PROVIDER_OWNER_TYPES } from "@/lib/payment-provider/owner-types"
import type {
  AttemptOwner,
  IBackofficeClientInvoicesRepository,
  PurchaseInvoiceRow,
} from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/IBackofficeClientInvoicesRepository"
import {
  buildInvoice,
  chargeClaim,
  INVOICE_PRECEDENCE,
  NO_ACTIONS,
  type ClientInvoiceStatus,
  type InvoiceRecord,
} from "./clientInvoice"
import type { InvoiceSource, InvoiceSourceContext, InvoiceSourceResult } from "./InvoiceSource"
import { dateKey } from "./localPayment"

const PURCHASE_INVOICE_PREFIX = "purchase:"

export const buildPurchaseInvoiceId = (purchaseId: string) => `${PURCHASE_INVOICE_PREFIX}${purchaseId}`

export function parsePurchaseInvoiceId(invoiceId: string): string | null {
  return invoiceId.startsWith(PURCHASE_INVOICE_PREFIX)
    ? invoiceId.slice(PURCHASE_INVOICE_PREFIX.length) || null
    : null
}

const STATUS: Record<string, ClientInvoiceStatus> = {
  pending: "UPCOMING",
  awaiting_payment: "UPCOMING",
  paid: "PAID",
  failed: "REFUSED",
  canceled: "CANCELED",
}

function externalPaymentOf(purchase: PurchaseInvoiceRow): ExternalPaymentRecord | null {
  const metadata = purchase.metadata as { externalPayment?: unknown } | null
  return purchase.status === "paid" ? readExternalPaymentRecord(metadata?.externalPayment) : null
}

export const purchaseAttemptOwner = (purchase: PurchaseInvoiceRow): AttemptOwner => ({
  tenantId: purchase.teamId ?? purchase.profileId,
  ownerType: PAYMENT_PROVIDER_OWNER_TYPES.PLATFORM_PURCHASE,
  ownerId: purchase.id,
})

/** Compras avulsas da plataforma (por exemplo, créditos de e-mail). */
export class PurchaseInvoiceSource implements InvoiceSource {
  readonly key = "purchases"

  constructor(private readonly repository: Pick<IBackofficeClientInvoicesRepository, "listPurchases">) {}

  async list(context: InvoiceSourceContext): Promise<InvoiceSourceResult> {
    const purchases = await this.repository.listPurchases(context.master.id)
    return { records: purchases.map((purchase) => purchaseRecord(purchase, context.timezone)) }
  }
}

function purchaseRecord(purchase: PurchaseInvoiceRow, timezone: string): InvoiceRecord {
  const externalPayment = externalPaymentOf(purchase)
  const status = externalPayment ? "PAID_EXTERNALLY" : (STATUS[purchase.status] ?? "UNKNOWN")
  const purchaseId = buildPurchaseInvoiceId(purchase.id)
  // A baixa externa já tinha id próprio antes desta origem existir; os dois levam à mesma fatura.
  const settledId = buildExternalPaymentInvoiceId("platform-purchase", purchase.id)
  const createdOn = dateKey(purchase.createdAt, timezone)
  const paidAt = externalPayment?.paidAt ?? purchase.paidAt?.toISOString() ?? null
  const billingType = purchase.billingType === "PIX" || purchase.billingType === "CREDIT_CARD" || purchase.billingType === "BOLETO"
    ? purchase.billingType
    : "UNDEFINED"

  return {
    invoice: buildInvoice({
      id: externalPayment ? settledId : purchaseId,
      invoiceIdDisplay: "Compra",
      invoiceName: "Cobrança",
      invoiceKind: "other",
      source: externalPayment ? "external_payment" : "purchase",
      status,
      value: purchase.amount,
      billingType: externalPayment ? "EXTERNAL" : billingType,
      description: purchase.description?.trim() || `Compra ${purchase.productSlug}`,
      dateCreated: createdOn,
      dueDate: createdOn,
      paymentDate: paidAt,
      confirmedDate: paidAt,
      externalReference: externalPayment?.reference ?? purchase.legacyChargeId,
      transactionReceiptUrl: externalPayment?.proofUrl ?? null,
      externalPayment,
      actions: { ...NO_ACTIONS, canMarkPaidExternally: status === "UPCOMING" },
    }),
    sortDate: new Date(paidAt ?? purchase.createdAt).getTime(),
    aliases: [externalPayment ? purchaseId : settledId],
    claims: purchase.legacyChargeId ? [chargeClaim(purchase.legacyChargeId)] : [],
    precedence: externalPayment ? INVOICE_PRECEDENCE.SETTLED_EXTERNALLY : INVOICE_PRECEDENCE.LOCAL_RECORD,
    attempts: [],
    attemptOwners: [purchaseAttemptOwner(purchase)],
    notificationSourceIds: [purchase.id],
  }
}
