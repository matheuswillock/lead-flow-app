import type { BackofficeClientInvoice } from "../../../../features/context/BackofficeClientDetailsTypes"

export interface BackofficeClientInvoiceDetails extends BackofficeClientInvoice {
  customerName: string
  netValue: number
  originalValue: number
  interestValue: number
  confirmedDate: string | null
  installmentNumber: number | null
  externalReference: string | null
  transactionReceiptUrl: string | null
  externalPayment: {
    reference: string
    proofUrl: string | null
    additionalProofUrls?: string[]
    operatorId: string
    paidAt: string
  } | null
}

export interface InvoiceAttemptEvent {
  kind: "attempt"
  id: string
  provider: string | null
  method: BackofficeClientInvoice["billingType"]
  status: BackofficeClientInvoice["status"]
  amount: number
  failureReason: string | null
  externalId: string | null
  occurredAt: string
}

export interface InvoiceNotificationEvent {
  kind: "notification"
  id: string
  channel: string
  title: string
  recipient: string
  status: string
  failureReason: string | null
  occurredAt: string
  updates: Array<{ id: string; type: string; occurredAt: string }>
}

export interface InvoiceExternalPaymentEvent {
  kind: "external_payment"
  id: string
  reference: string
  proofUrls: string[]
  occurredAt: string
}

export type InvoiceHistoryEvent = InvoiceAttemptEvent | InvoiceNotificationEvent | InvoiceExternalPaymentEvent

export interface InvoiceHistory {
  events: InvoiceHistoryEvent[]
  /** Canais de aviso que não puderam ser consultados. */
  incompleteChannels: string[]
}
