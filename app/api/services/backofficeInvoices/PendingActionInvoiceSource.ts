import {
  buildPendingActionInvoiceId,
  classifyPendingActionInvoice,
} from "@/app/api/shared/billing/invoiceClassification"
import {
  buildPendingActionDescription,
  readPayloadCharge,
  readPendingActionPayload,
} from "@/app/api/shared/billing/pendingActionBilling"
import { readExternalPaymentRecord } from "@/lib/billing/external-payment"
import { PAYMENT_PROVIDER_OWNER_TYPES } from "@/lib/payment-provider/owner-types"
import { getFullUrl } from "@/lib/utils/app-url"
import type {
  IBackofficeClientInvoicesRepository,
  PendingActionInvoiceRow,
} from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/IBackofficeClientInvoicesRepository"
import {
  buildInvoice,
  chargeClaim,
  INVOICE_PRECEDENCE,
  pendingActionClaim,
  type ClientInvoiceBillingType,
  type ClientInvoiceStatus,
  type InvoiceRecord,
} from "./clientInvoice"
import type { InvoiceSource, InvoiceSourceContext, InvoiceSourceResult } from "./InvoiceSource"
import { dateKey } from "./localPayment"

const OPEN_STATUS: Record<string, ClientInvoiceStatus> = {
  pending: "UPCOMING",
  failed: "REFUSED",
  canceled: "CANCELED",
}

const BILLING_TYPES: readonly ClientInvoiceBillingType[] = ["PIX", "BOLETO", "CREDIT_CARD", "EXTERNAL"]

/** Add-ons (usuário e time) cobrados do cliente, inclusive os cancelados. */
export class PendingActionInvoiceSource implements InvoiceSource {
  readonly key = "pending_actions"

  constructor(private readonly repository: Pick<IBackofficeClientInvoicesRepository, "listPendingActions">) {}

  async list(context: InvoiceSourceContext): Promise<InvoiceSourceResult> {
    const actions = await this.repository.listPendingActions(context.master.id)
    return {
      records: actions.flatMap((action) => {
        const record = pendingActionRecord(action, context.timezone)
        return record ? [record] : []
      }),
    }
  }
}

function statusOf(action: PendingActionInvoiceRow, payload: Record<string, unknown>): ClientInvoiceStatus {
  if (action.status !== "applied") return OPEN_STATUS[action.status] ?? "UNKNOWN"
  if (payload.paymentStatus === "WAIVED") return "WAIVED"
  if (payload.paymentStatus === "EXTERNAL" || readExternalPaymentRecord(payload.externalPayment)) {
    return "PAID_EXTERNALLY"
  }
  // Aplicada sem cobrança emitida: o add-on foi liberado sem pagamento.
  return action.paymentId || action.provider ? "PAID" : "WAIVED"
}

function pendingActionRecord(action: PendingActionInvoiceRow, timezone: string): InvoiceRecord | null {
  const payload = readPendingActionPayload(action.payload)
  const value = readPayloadCharge(payload)
  if (value <= 0) return null

  const status = statusOf(action, payload)
  const externalPayment = readExternalPaymentRecord(payload.externalPayment)
  const isExternal = status === "PAID_EXTERNALLY"
  const classification = classifyPendingActionInvoice(action.actionType)
  const id = buildPendingActionInvoiceId(action.id)
  const createdOn = dateKey(action.createdAt, timezone)
  const paidAt = externalPayment?.paidAt ?? (status === "PAID" ? action.updatedAt.toISOString() : null)
  const billingType = BILLING_TYPES.find((type) => type === payload.billingType) ?? "UNDEFINED"
  const isPending = action.status === "pending"

  return {
    invoice: buildInvoice({
      id,
      invoiceIdDisplay: classification.invoiceName,
      invoiceName: classification.invoiceName,
      invoiceKind: classification.invoiceKind,
      source: "pending_action",
      provider: isExternal ? null : action.provider,
      status,
      value,
      billingType: isExternal ? "EXTERNAL" : billingType,
      description: buildPendingActionDescription(action.actionType, payload),
      dateCreated: createdOn,
      dueDate: createdOn,
      paymentDate: paidAt,
      confirmedDate: paidAt,
      externalReference: externalPayment?.reference ?? id,
      transactionReceiptUrl: externalPayment?.proofUrl ?? null,
      checkoutUrl: isPending ? getFullUrl(`/addon-checkout/${action.id}`) : null,
      pendingActionId: action.id,
      externalPayment,
      actions: {
        canEdit: false,
        canCancel: isPending || action.status === "failed",
        canMarkPaidExternally: isPending,
        canNotify: false,
      },
    }),
    sortDate: action.createdAt.getTime(),
    aliases: [],
    claims: [pendingActionClaim(action.id), ...(action.paymentId ? [chargeClaim(action.paymentId)] : [])],
    precedence: isExternal ? INVOICE_PRECEDENCE.SETTLED_EXTERNALLY : INVOICE_PRECEDENCE.LOCAL_RECORD,
    attempts: [],
    attemptOwners: [
      {
        tenantId: action.masterId,
        ownerType: PAYMENT_PROVIDER_OWNER_TYPES.PENDING_ACTION_ADDON,
        ownerId: action.id,
      },
    ],
    notificationSourceIds: [action.id],
  }
}
