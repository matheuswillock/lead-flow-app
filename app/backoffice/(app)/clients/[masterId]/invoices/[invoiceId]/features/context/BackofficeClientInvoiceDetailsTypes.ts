import type { ExternalPaymentOrigin } from "../../../../features/context/BackofficeClientDetailsTypes"

export interface BackofficeClientInvoiceDetails {
  id: string
  invoiceIdDisplay: string
  invoiceName: string
  invoiceKind: "subscription" | "addon_user" | "addon_team" | "other"
  source: "asaas" | "pending_action" | "adhesion_external" | "external_payment"
  customerName: string
  status: string
  statusGroup: "paid" | "overdue" | "upcoming" | "other"
  value: number
  netValue: number
  originalValue: number
  interestValue: number
  billingType: string
  description: string
  dateCreated: string | null
  dueDate: string | null
  paymentDate: string | null
  confirmedDate: string | null
  invoiceNumber: string | null
  installmentNumber: number | null
  externalReference: string | null
  invoiceUrl: string | null
  bankSlipUrl: string | null
  transactionReceiptUrl: string | null
  deleted: boolean
  checkoutUrl: string | null
  pendingActionId: string | null
  /** Registro local que recebe a baixa externa; ausente/`null` quando a fatura não tem onde gravá-la. */
  externalPaymentOrigin?: ExternalPaymentOrigin | null
  externalPayment?: {
    reference: string
    proofUrl: string | null
    operatorId: string
    paidAt: string
  } | null
}
