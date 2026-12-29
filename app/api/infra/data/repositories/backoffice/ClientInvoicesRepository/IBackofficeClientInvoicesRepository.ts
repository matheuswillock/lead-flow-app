import type { PaymentProviderEnvironment } from "@/lib/payment-provider/types"

/** Pagamento local emitido por um provedor, sem dados do pagador. */
export type LocalPaymentAttemptRow = {
  readonly id: string
  readonly amountCents: number
  readonly status: string
  readonly provider: string
  readonly providerAttemptId: string | null
  readonly providerExternalId: string | null
  readonly paymentInstructions: unknown
  readonly failureReason: string | null
  readonly confirmedAt: Date | null
  readonly completedAt: Date | null
  readonly createdAt: Date
}

export type AdhesionPaymentRow = LocalPaymentAttemptRow & {
  readonly ledgerInstallmentIndexes: number[]
}

export type AdhesionInvoiceRow = {
  readonly id: string
  readonly productName: string | null
  readonly status: string
  readonly totalAmount: number
  readonly installmentLedger: unknown
  /** Cobrança principal do checkout antigo, quando a adesão não tem parcelas no ledger. */
  readonly legacyChargeId: string | null
  readonly paidAt: Date | null
  readonly canceledAt: Date | null
  readonly createdAt: Date
  readonly payments: readonly AdhesionPaymentRow[]
}

export type RenewalPaymentRow = LocalPaymentAttemptRow & {
  readonly accountId: string
  readonly teamId: string | null
  readonly cycle: string
  readonly externalPayment: unknown
}

export type PurchaseInvoiceRow = {
  readonly id: string
  readonly profileId: string
  readonly teamId: string | null
  readonly productSlug: string
  readonly status: string
  readonly billingType: string | null
  readonly amount: number
  readonly description: string | null
  readonly metadata: unknown
  readonly legacyChargeId: string | null
  readonly paidAt: Date | null
  readonly createdAt: Date
}

export type PendingActionInvoiceRow = {
  readonly id: string
  readonly masterId: string
  readonly actionType: string
  readonly status: string
  readonly paymentId: string | null
  readonly provider: string | null
  readonly payload: unknown
  readonly createdAt: Date
  readonly updatedAt: Date
}

/** Dono de uma sessão de cobrança; o `tenantId` deixa a busca usar o índice da tabela. */
export type AttemptOwner = {
  readonly tenantId: string
  readonly ownerType: string
  readonly ownerId: string
}

export type ProviderAttemptRow = {
  readonly id: string
  readonly ownerType: string
  readonly ownerId: string
  readonly provider: string
  readonly environment: PaymentProviderEnvironment
  readonly externalAccountContext: string
  readonly status: string
  readonly externalId: string | null
  readonly unknownReason: string | null
  readonly paymentInstructions: unknown
  readonly createdAt: Date
  readonly updatedAt: Date
}

export type InvoiceEmailRow = {
  readonly id: string
  readonly recipientEmail: string
  readonly subject: string
  readonly status: string
  readonly errorMessage: string | null
  readonly sentAt: Date | null
  readonly createdAt: Date
  readonly events: ReadonlyArray<{ readonly id: string; readonly type: string; readonly occurredAt: Date }>
}

/** Leituras da aba Faturas do cliente no backoffice. Nenhuma consulta devolve dados do pagador. */
export interface IBackofficeClientInvoicesRepository {
  listAdhesions(profileId: string): Promise<AdhesionInvoiceRow[]>
  listRenewals(accountId: string): Promise<RenewalPaymentRow[]>
  listPurchases(profileId: string): Promise<PurchaseInvoiceRow[]>
  listPendingActions(masterId: string): Promise<PendingActionInvoiceRow[]>
  listProviderAttempts(owners: readonly AttemptOwner[]): Promise<ProviderAttemptRow[]>
  listEmails(input: {
    readonly profileId: string
    readonly sourceIds: readonly string[]
    readonly limit: number
  }): Promise<InvoiceEmailRow[]>
}
