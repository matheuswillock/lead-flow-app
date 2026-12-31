import type { InvoiceKind } from "@/app/api/shared/billing/invoiceClassification"
import type { AttemptOwner } from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/IBackofficeClientInvoicesRepository"
import type { ExternalPaymentRecord } from "@/lib/billing/external-payment"

export type ClientInvoiceStatus =
  | "PAID"
  | "PAID_EXTERNALLY"
  | "UPCOMING"
  | "OVERDUE"
  | "EXPIRED"
  | "REFUSED"
  | "CANCELED"
  | "REFUNDED"
  | "IN_REVIEW"
  | "WAIVED"
  | "UNKNOWN"

/** `closed` reúne o que foi cancelado ou não chegou a ser pago. */
export type ClientInvoiceStatusGroup = "paid" | "overdue" | "upcoming" | "closed"

const STATUS_GROUPS: Record<ClientInvoiceStatus, ClientInvoiceStatusGroup> = {
  PAID: "paid",
  PAID_EXTERNALLY: "paid",
  UPCOMING: "upcoming",
  OVERDUE: "overdue",
  EXPIRED: "closed",
  REFUSED: "closed",
  CANCELED: "closed",
  REFUNDED: "closed",
  IN_REVIEW: "closed",
  WAIVED: "closed",
  UNKNOWN: "closed",
}

export function statusGroupOf(status: ClientInvoiceStatus): ClientInvoiceStatusGroup {
  return STATUS_GROUPS[status]
}

export type ClientInvoiceSource =
  | "provider"
  | "adhesion"
  | "renewal"
  | "purchase"
  | "pending_action"
  | "external_payment"

export type ClientInvoiceBillingType = "PIX" | "BOLETO" | "CREDIT_CARD" | "EXTERNAL" | "UNDEFINED"

/** O que o operador pode fazer com a fatura. A tela só obedece; a rota de escrita valida de novo. */
export type ClientInvoiceActions = {
  readonly canEdit: boolean
  readonly canCancel: boolean
  readonly canMarkPaidExternally: boolean
  readonly canNotify: boolean
}

export const NO_ACTIONS: ClientInvoiceActions = Object.freeze({
  canEdit: false,
  canCancel: false,
  canMarkPaidExternally: false,
  canNotify: false,
})

export type ClientInvoice = {
  readonly id: string
  readonly invoiceIdDisplay: string
  readonly invoiceName: string
  readonly invoiceKind: InvoiceKind
  readonly source: ClientInvoiceSource
  /** Chave do provedor que cobrou; `null` enquanto nenhuma cobrança foi emitida. */
  readonly provider: string | null
  readonly status: ClientInvoiceStatus
  readonly statusGroup: ClientInvoiceStatusGroup
  readonly value: number
  readonly netValue: number
  readonly originalValue: number
  readonly interestValue: number
  readonly billingType: ClientInvoiceBillingType
  readonly description: string
  readonly dateCreated: string | null
  readonly dueDate: string | null
  readonly paymentDate: string | null
  readonly confirmedDate: string | null
  readonly invoiceNumber: string | null
  readonly installmentNumber: number | null
  readonly externalReference: string | null
  readonly invoiceUrl: string | null
  readonly bankSlipUrl: string | null
  readonly transactionReceiptUrl: string | null
  readonly checkoutUrl: string | null
  readonly pendingActionId: string | null
  readonly externalPayment: ExternalPaymentRecord | null
  readonly actions: ClientInvoiceActions
}

/** Tentativa de pagamento conhecida pelo registro local que originou a fatura. */
export type KnownAttempt = {
  readonly id: string
  /** Dono da sessão no provedor, para detalhar cada tentativa; `null` quando não há sessão. */
  readonly ownerId: string | null
  readonly provider: string | null
  readonly method: ClientInvoiceBillingType
  readonly status: ClientInvoiceStatus
  readonly amount: number
  readonly failureReason: string | null
  readonly externalId: string | null
  readonly occurredAt: string
}

/** Fatura mais o que o servidor usa para deduplicar, localizar e montar o histórico. */
export type InvoiceRecord = {
  readonly invoice: ClientInvoice
  readonly sortDate: number
  /** Outros ids que levam a esta fatura (tentativas agrupadas, id anterior à baixa). */
  readonly aliases: readonly string[]
  /**
   * Chaves da mesma dívida vista por origens diferentes. Quando duas faturas disputam uma chave,
   * fica a de maior `precedence`.
   */
  readonly claims: readonly string[]
  readonly precedence: number
  readonly attempts: readonly KnownAttempt[]
  readonly attemptOwners: readonly AttemptOwner[]
  readonly notificationSourceIds: readonly string[]
}

/** Baixa externa registrada > cobrança lida do provedor > registro local. */
export const INVOICE_PRECEDENCE = { SETTLED_EXTERNALLY: 3, PROVIDER_CHARGE: 2, LOCAL_RECORD: 1 } as const

export const chargeClaim = (externalId: string) => `charge:${externalId}`
export const pendingActionClaim = (id: string) => `pending-action:${id}`

type InvoiceDraft = Pick<
  ClientInvoice,
  "id" | "invoiceName" | "invoiceKind" | "source" | "status" | "value" | "description"
> &
  Partial<Omit<ClientInvoice, "statusGroup">>

/** Preenche o que a origem não conhece com o valor neutro de cada campo. */
export function buildInvoice(draft: InvoiceDraft): ClientInvoice {
  return {
    invoiceIdDisplay: draft.id,
    provider: null,
    netValue: draft.value,
    originalValue: draft.value,
    interestValue: 0,
    billingType: "UNDEFINED",
    dateCreated: null,
    dueDate: null,
    paymentDate: null,
    confirmedDate: null,
    invoiceNumber: null,
    installmentNumber: null,
    externalReference: null,
    invoiceUrl: null,
    bankSlipUrl: null,
    transactionReceiptUrl: null,
    checkoutUrl: null,
    pendingActionId: null,
    externalPayment: null,
    actions: NO_ACTIONS,
    ...draft,
    statusGroup: statusGroupOf(draft.status),
  }
}

/** Mantém, para cada dívida, só a fatura da origem de maior precedência. */
export function dedupeInvoices(records: readonly InvoiceRecord[]): InvoiceRecord[] {
  const claimed = new Set<string>()
  return [...records]
    .sort((a, b) => b.precedence - a.precedence)
    .filter((record) => {
      if (record.claims.some((claim) => claimed.has(claim))) return false
      for (const claim of record.claims) claimed.add(claim)
      return true
    })
}
