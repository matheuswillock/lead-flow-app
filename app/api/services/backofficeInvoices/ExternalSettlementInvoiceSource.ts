import {
  buildExternalPaymentRows,
  parseExternalPaymentInvoiceId,
  type ExternalPaymentInvoiceRow,
} from "@/app/api/shared/billing/externalPaymentInvoice"
import { buildInvoice, chargeClaim, INVOICE_PRECEDENCE, type InvoiceRecord } from "./clientInvoice"
import type { InvoiceSource, InvoiceSourceContext, InvoiceSourceResult } from "./InvoiceSource"
import { uniqueTexts } from "./localPayment"

type SettlementRows = Parameters<typeof buildExternalPaymentRows>[0]

export type ExternalSettlementDependencies = {
  readonly listChangeOrderEvents: (
    masterId: string
  ) => Promise<Array<SettlementRows["orderEvents"][number] & { readonly paymentId: string | null }>>
  readonly listProviderCharges: (masterId: string) => Promise<NonNullable<SettlementRows["asaasCharges"]>>
}

/**
 * Ordens de alteração e cobranças sem registro próprio regularizadas por baixa externa: a cobrança foi
 * cancelada no provedor, então a fatura passa a vir do registro da baixa.
 */
export class ExternalSettlementInvoiceSource implements InvoiceSource {
  readonly key = "external_settlements"

  constructor(private readonly dependencies: ExternalSettlementDependencies) {}

  async list(context: InvoiceSourceContext): Promise<InvoiceSourceResult> {
    const [orderEvents, charges] = await Promise.all([
      this.dependencies.listChangeOrderEvents(context.master.id),
      this.dependencies.listProviderCharges(context.master.id),
    ])
    const chargeByOrder = new Map(orderEvents.map((event) => [event.changeOrderId, event.paymentId]))
    return {
      records: buildExternalPaymentRows({ purchases: [], orderEvents, asaasCharges: charges }).map((row) => {
        const settled = parseExternalPaymentInvoiceId(row.id)
        const ownerId = settled?.ownerId ?? null
        const chargeId = settled?.kind === "change-order" ? (chargeByOrder.get(settled.ownerId) ?? null) : ownerId
        return toRecord(row, ownerId, chargeId)
      }),
    }
  }
}

function toRecord(row: ExternalPaymentInvoiceRow, ownerId: string | null, chargeId: string | null): InvoiceRecord {
  return {
    invoice: buildInvoice({
      id: row.id,
      invoiceIdDisplay: row.invoiceName,
      invoiceName: row.invoiceName,
      invoiceKind: row.invoiceKind,
      source: "external_payment",
      status: "PAID_EXTERNALLY",
      value: row.value,
      billingType: "EXTERNAL",
      description: row.description,
      dateCreated: row.dateCreated,
      dueDate: row.dueDate,
      paymentDate: row.paymentDate,
      confirmedDate: row.paymentDate,
      externalReference: row.externalPayment.reference,
      transactionReceiptUrl: row.externalPayment.proofUrl,
      externalPayment: row.externalPayment,
    }),
    sortDate: row.sortDate,
    aliases: [],
    claims: chargeId ? [chargeClaim(chargeId)] : [],
    precedence: INVOICE_PRECEDENCE.SETTLED_EXTERNALLY,
    attempts: [],
    attemptOwners: [],
    notificationSourceIds: uniqueTexts([ownerId, chargeId]),
  }
}
