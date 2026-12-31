import type {
  IndeterminatePaymentResult,
  PaymentCapability,
  PaymentMethod,
  PaymentProviderEnvironment,
  PaymentProviderKey,
  ProviderCardPaymentResult,
  ProviderPixPaymentResult,
  ProviderStatusResult,
  ProviderWebhookEvent,
} from "./types"

export type PaymentCustomer = {
  readonly name: string
  readonly email: string
  readonly taxId: string
  readonly cellphone: string
}

type OneTimePaymentInputBase = {
  readonly amountInCents: number
  readonly externalReference?: string
  readonly metadata?: Readonly<Record<string, string>>
  readonly customer: PaymentCustomer
}

export type CreatePixPaymentInput = OneTimePaymentInputBase

export type CreateCardPaymentInput = OneTimePaymentInputBase & {
  /** Token de cartão de uso único emitido pelo provedor; nunca PAN/CVV. */
  readonly token: string
  readonly tokenIssuedAt: Date
  readonly installments?: number
}

export type ProviderPixPaymentOutcome = ProviderPixPaymentResult | IndeterminatePaymentResult
export type ProviderCardPaymentOutcome = ProviderCardPaymentResult | IndeterminatePaymentResult

export interface CustomerCapability {
  createCustomer(input: PaymentCustomer): Promise<{ readonly externalId: string }>
}

export interface CatalogCapability {
  syncProduct(input: { readonly name: string; readonly amountInCents: number }): Promise<void>
}

export interface OneTimePaymentCapability {
  createPixPayment(input: CreatePixPaymentInput): Promise<ProviderPixPaymentOutcome>
  createCardPayment(input: CreateCardPaymentInput): Promise<ProviderCardPaymentOutcome>
}

export interface PaymentQueryCapability {
  getStatus(input: {
    readonly externalId: string
    readonly method: PaymentMethod
  }): Promise<ProviderStatusResult>
  /**
   * Resolve the provider's charge id from an attempt-unique reference that was
   * sent at creation time (PIX: externalId; CARD: not supported by provider).
   * Returns null when the reference does not map to a charge (e.g. the
   * indeterminate call never created a charge on the provider side).
   */
  findPaymentIdByReference?(input: {
    readonly reference: string
    readonly method: PaymentMethod
  }): Promise<string | null>
}

export interface FullRefundCapability {
  refundFull(input: {
    readonly externalId: string
    readonly reason?: string
  }): Promise<{ readonly externalId: string; readonly status: "REFUNDED" }>
}

export type ChargeCancellationResult =
  | { readonly outcome: "CANCELED" }
  | {
      readonly outcome: "ALREADY_PAID"
      readonly amountInCents: number | null
      readonly paidAt: string | null
    }

/**
 * Encerra uma cobrança já emitida. Só devolve CANCELED com a remoção confirmada pelo provider;
 * cobrança paga nunca é cancelada (ALREADY_PAID) e qualquer dúvida lança, para não cobrar duas vezes.
 */
export interface ChargeCancellationCapability {
  closeIssuedCharge(input: { readonly externalId: string }): Promise<ChargeCancellationResult>
}

export type RawWebhookRequest = {
  readonly rawBody: string
  readonly signature: string | null
  readonly query: Readonly<Record<string, string | null>>
}

declare const verifiedWebhookBrand: unique symbol

/**
 * Webhook cuja verificação de transporte já ocorreu. O brand de tipo impede
 * que um objeto estrutural forjado seja aceito por `normalizeEvent`; apenas
 * `verifyRequest` deve produzi-lo.
 */
export type VerifiedWebhook = {
  readonly rawBody: string
  readonly environment: PaymentProviderEnvironment
  readonly [verifiedWebhookBrand]: true
}

export interface WebhookCapability {
  verifyRequest(input: RawWebhookRequest): VerifiedWebhook
  normalizeEvent(input: VerifiedWebhook): ProviderWebhookEvent | null
}

export type ProviderHealthCheckResult =
  | { readonly healthy: true }
  | { readonly healthy: false; readonly errorCode: string; readonly errorMessage: string }

/** Sondagem leve da conta do provider. Nunca lança nem expõe segredos. */
export interface HealthCheckCapability {
  checkHealth(): Promise<ProviderHealthCheckResult>
}

/** Estado de uma cobrança emitida por uma recorrência do provedor. `CLOSED` = removida, estornada ou sem efeito. */
export type RecurringChargeStatus = "PAID" | "OPEN" | "CLOSED"

export type RecurringCharge = {
  readonly externalId: string
  /** Vencimento no calendário do provedor (`AAAA-MM-DD`). */
  readonly dueDate: string
  readonly status: RecurringChargeStatus
}

export type RecurrenceSnapshot = {
  readonly externalId: string
  /** `ended` = a recorrência não emite novas cobranças (inativada ou encerrada). */
  readonly status: "active" | "past_due" | "ended" | "unknown"
  /** Vencimento da próxima cobrança que a recorrência emitiria (`AAAA-MM-DD`). */
  readonly nextDueDate: string | null
  readonly cycle: string | null
  readonly startedAt: string | null
  readonly endsAt: string | null
  readonly paymentMethod: "CARD" | "OTHER"
  /** Token do cartão guardado pelo provedor, quando a recorrência cobra em cartão. */
  readonly storedCardToken: string | null
}

/**
 * Recorrência criada no provedor antes do checkout interno (decisões 27 e 28). Serve só para
 * encerrá-la: consultar, parar a emissão e cancelar cobranças em aberto. Nenhum fluxo novo cria
 * recorrência no provedor (decisão 4).
 */
export interface RecurringBillingCapability {
  /** `null` quando o provedor não conhece a recorrência. */
  getRecurrence(recurrenceId: string): Promise<RecurrenceSnapshot | null>
  listRecurrenceCharges(recurrenceId: string): Promise<readonly RecurringCharge[]>
  /** Para a emissão de novas cobranças. As já emitidas continuam como estão. Idempotente. */
  stopRecurrence(recurrenceId: string): Promise<void>
  /** Cancela uma cobrança em aberto. `false` quando o provedor recusa (por exemplo, já paga). */
  cancelCharge(chargeId: string): Promise<boolean>
}

/** Situação de uma cobrança no provedor, sem os códigos próprios de cada um. */
export type ProviderChargeStatus =
  | "OPEN"
  | "OVERDUE"
  | "PAID"
  | "REFUNDED"
  | "REFUSED"
  | "CANCELED"
  /** Disputa, contestação ou estorno em andamento. */
  | "IN_REVIEW"
  | "UNKNOWN"

export type ProviderChargeMethod = "PIX" | "CARD" | "BOLETO" | "UNDEFINED"

/** Cobrança lida do provedor. Datas no calendário do provedor (`AAAA-MM-DD`). */
export type ProviderCharge = {
  readonly externalId: string
  /** Número da cobrança exibido ao cliente, quando o provedor tem um. */
  readonly displayNumber: string | null
  readonly status: ProviderChargeStatus
  readonly method: ProviderChargeMethod
  readonly amountInCents: number
  readonly netAmountInCents: number | null
  readonly originalAmountInCents: number | null
  readonly interestInCents: number | null
  readonly description: string | null
  readonly createdOn: string | null
  readonly dueOn: string | null
  readonly paidOn: string | null
  readonly confirmedOn: string | null
  readonly installmentNumber: number | null
  /** Referência que enviamos ao emitir a cobrança. */
  readonly reference: string | null
  /** Recorrência que emitiu a cobrança; `null` em cobrança avulsa. */
  readonly recurrenceId: string | null
  readonly paymentUrl: string | null
  readonly bankSlipUrl: string | null
  readonly receiptUrl: string | null
}

/**
 * Consulta das cobranças que só existem no provedor (sem registro no nosso banco). Provedor cujas
 * cobranças já são gravadas localmente não precisa desta capacidade.
 */
export interface ChargeHistoryCapability {
  listCustomerCharges(customerId: string): Promise<readonly ProviderCharge[]>
  /** `null` quando a cobrança não existe nesta conta ou pertence a outro cliente. */
  getCustomerCharge(input: {
    readonly externalId: string
    readonly customerId: string
  }): Promise<ProviderCharge | null>
}

export interface PaymentProviderMetadata {
  readonly key: PaymentProviderKey
  readonly capabilities: readonly PaymentCapability[]
  readonly environment: PaymentProviderEnvironment
}
