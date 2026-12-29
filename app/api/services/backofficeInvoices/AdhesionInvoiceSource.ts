import {
  buildAdhesionExternalInvoiceId,
  readInstallmentLedger,
  type AdhesionInstallmentLedgerEntry,
} from "@/lib/backoffice-adhesions/installment-ledger"
import { resolveAdhesionInstallmentDueDate } from "@/lib/backoffice-adhesions/installment-due-date"
import { PAYMENT_PROVIDER_OWNER_TYPES } from "@/lib/payment-provider/owner-types"
import type {
  AdhesionInvoiceRow,
  AdhesionPaymentRow,
  IBackofficeClientInvoicesRepository,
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
import { billingTypeOf, dateKey, localPaymentStatus, toKnownAttempt, uniqueTexts } from "./localPayment"

const ADHESION_INVOICE_PREFIX = "adhesion:"

/**
 * Adesões que criaram a conta. Com parcelas no ledger, cada parcela é uma fatura e os pagamentos que
 * a cobraram são tentativas dela; sem ledger, a adesão inteira é uma fatura.
 */
export class AdhesionInvoiceSource implements InvoiceSource {
  readonly key = "adhesions"

  constructor(private readonly repository: Pick<IBackofficeClientInvoicesRepository, "listAdhesions">) {}

  async list(context: InvoiceSourceContext): Promise<InvoiceSourceResult> {
    const adhesions = await this.repository.listAdhesions(context.master.id)
    return {
      records: adhesions.flatMap((adhesion) => {
        const ledger = readInstallmentLedger(adhesion.installmentLedger)
        if (ledger.length > 0) return ledger.map((entry) => installmentRecord(adhesion, entry, context))
        const whole = wholeAdhesionRecord(adhesion, context)
        return whole ? [whole] : []
      }),
    }
  }
}

function sharedRecordFields(adhesion: AdhesionInvoiceRow, payments: readonly AdhesionPaymentRow[], now: Date) {
  return {
    attempts: payments.map((payment) => toKnownAttempt(payment, now)),
    attemptOwners: payments.map((payment) => ({
      tenantId: adhesion.id,
      ownerType: PAYMENT_PROVIDER_OWNER_TYPES.BACKOFFICE_ADHESION,
      ownerId: payment.id,
    })),
    notificationSourceIds: [adhesion.id, ...payments.map((payment) => payment.id)],
  }
}

const isPaid = (payment: AdhesionPaymentRow) => payment.status === "completed" || payment.status === "confirmed"

function installmentStatus(
  entry: AdhesionInstallmentLedgerEntry,
  payments: readonly AdhesionPaymentRow[],
  adhesion: AdhesionInvoiceRow,
  dueDate: string,
  today: string
): ClientInvoiceStatus {
  if (entry.status === "paid") return entry.paymentSource === "EXTERNAL" ? "PAID_EXTERNALLY" : "PAID"
  if (payments.some(isPaid)) return "PAID"
  if (payments.some((payment) => payment.status === "review")) return "IN_REVIEW"
  if (adhesion.status === "canceled") return "CANCELED"
  return dueDate < today ? "OVERDUE" : "UPCOMING"
}

function installmentRecord(
  adhesion: AdhesionInvoiceRow,
  entry: AdhesionInstallmentLedgerEntry,
  { timezone, now }: InvoiceSourceContext
): InvoiceRecord {
  // Pagamento sem índices cobre a adesão inteira; com índices, só as parcelas dele.
  const payments = adhesion.payments.filter(
    ({ ledgerInstallmentIndexes: indexes }) => indexes.length === 0 || indexes.includes(entry.index)
  )
  const dueDate = resolveAdhesionInstallmentDueDate(adhesion.createdAt, entry.index, timezone)
  const status = installmentStatus(entry, payments, adhesion, dueDate, dateKey(now, timezone))
  const settledPayment = payments.find(isPaid)
  const paidAt =
    entry.paidAt ??
    settledPayment?.confirmedAt?.toISOString() ??
    (entry.status === "paid" ? (adhesion.paidAt?.toISOString() ?? null) : null)
  const isExternal = status === "PAID_EXTERNALLY"
  const productName = adhesion.productName?.trim() || "Adesão"
  const id = buildAdhesionExternalInvoiceId(adhesion.id, entry.index)
  const latestPayment = settledPayment ?? payments.at(-1)
  const isOpen = status === "UPCOMING" || status === "OVERDUE"

  return {
    invoice: buildInvoice({
      id,
      invoiceIdDisplay: `Parcela ${entry.index + 1}`,
      invoiceName: productName,
      invoiceKind: "subscription",
      source: "adhesion",
      provider: isExternal ? null : (entry.provider ?? latestPayment?.provider ?? null),
      status,
      value: entry.amount,
      billingType: isExternal ? "EXTERNAL" : billingTypeOf(latestPayment?.paymentInstructions),
      description: `${describeAdhesion(adhesion.productName)}: parcela ${entry.index + 1}`,
      dateCreated: dateKey(adhesion.createdAt, timezone),
      dueDate,
      paymentDate: paidAt,
      confirmedDate: paidAt,
      installmentNumber: entry.index + 1,
      externalReference: entry.externalPayment?.reference ?? entry.externalId,
      transactionReceiptUrl: entry.externalPayment?.proofUrl ?? null,
      externalPayment: entry.externalPayment ?? null,
      actions: { ...NO_ACTIONS, canMarkPaidExternally: isOpen },
    }),
    sortDate: new Date(paidAt ?? dueDate).getTime(),
    aliases: [],
    claims: entry.externalId ? [chargeClaim(entry.externalId)] : [],
    precedence: isExternal ? INVOICE_PRECEDENCE.SETTLED_EXTERNALLY : INVOICE_PRECEDENCE.LOCAL_RECORD,
    ...sharedRecordFields(adhesion, payments, now),
  }
}

function wholeAdhesionRecord(
  adhesion: AdhesionInvoiceRow,
  { timezone, now }: InvoiceSourceContext
): InvoiceRecord | null {
  const { payments } = adhesion
  const payment = payments.find(isPaid) ?? payments.at(-1)
  // Sem pagamento nem cobrança antiga (por exemplo, cortesia) não há fatura.
  if (!payment && !adhesion.legacyChargeId) return null

  const status = wholeAdhesionStatus(adhesion, payment, now)
  const paidAt =
    status === "PAID" ? ((payment?.confirmedAt ?? adhesion.paidAt)?.toISOString() ?? null) : null
  const productName = adhesion.productName?.trim() || "Adesão"
  const createdOn = dateKey(adhesion.createdAt, timezone)

  return {
    invoice: buildInvoice({
      id: `${ADHESION_INVOICE_PREFIX}${adhesion.id}`,
      invoiceIdDisplay: "Adesão",
      invoiceName: productName,
      invoiceKind: "subscription",
      source: "adhesion",
      provider: payment?.provider ?? null,
      status,
      value: payment ? payment.amountCents / 100 : adhesion.totalAmount,
      billingType: billingTypeOf(payment?.paymentInstructions),
      description: describeAdhesion(adhesion.productName),
      dateCreated: createdOn,
      dueDate: payment ? dateKey(payment.createdAt, timezone) : createdOn,
      paymentDate: paidAt,
      confirmedDate: paidAt,
      externalReference: payment?.providerExternalId ?? adhesion.legacyChargeId,
    }),
    sortDate: new Date(paidAt ?? payment?.createdAt ?? adhesion.createdAt).getTime(),
    aliases: payments.map((item) => item.id),
    claims: uniqueTexts([adhesion.legacyChargeId, payment?.providerExternalId]).map(chargeClaim),
    precedence: INVOICE_PRECEDENCE.LOCAL_RECORD,
    ...sharedRecordFields(adhesion, payments, now),
  }
}

function wholeAdhesionStatus(
  adhesion: AdhesionInvoiceRow,
  payment: AdhesionPaymentRow | undefined,
  now: Date
): ClientInvoiceStatus {
  if (payment) return localPaymentStatus(payment, now)
  if (adhesion.status === "paid") return "PAID"
  if (adhesion.status === "canceled") return "CANCELED"
  return adhesion.status === "overdue" ? "OVERDUE" : "UPCOMING"
}

function describeAdhesion(productName: string | null | undefined): string {
  return ["Adesão", productName?.trim()].filter(Boolean).join(" ")
}
