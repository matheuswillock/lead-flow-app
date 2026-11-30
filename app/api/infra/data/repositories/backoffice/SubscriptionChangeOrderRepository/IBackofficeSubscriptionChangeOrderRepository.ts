import type {
  AsaasAccount,
  BackofficeAdhesionBillingCycle,
  SubscriptionLifecycleEvent,
  SubscriptionStatus,
} from "@prisma/client"

/** Dados de cobrança do master (G2) — o mínimo para criar/verificar customer Asaas. */
export interface ChangeOrderBillingProfile {
  id: string
  fullName: string | null
  email: string
  cpfCnpj: string | null
  phone: string | null
  postalCode: string | null
  address: string | null
  addressNumber: string | null
  neighborhood: string | null
  complement: string | null
  asaasCustomerId: string | null
  asaasCustomerAccount: AsaasAccount
}

/** Contexto do plano atual do master (E6/G1) — mesma cadeia real de E5 (assinatura → adesão → produto). */
export interface ChangeOrderMasterContext {
  hasPermanentSubscription: boolean
  currentProductId: string | null
  currentCycle: BackofficeAdhesionBillingCycle | null
  currentChargedAmount: number | null
  /** Achado cursor[bot] no PR #1167 (rodada 2): gate de create()/generatePayment(). */
  currentSubscriptionStatus: SubscriptionStatus | null
  currentPeriodEnd: Date | null
  billingProfile: ChangeOrderBillingProfile
}

export interface ChangeOrderTargetProduct {
  id: string
  name: string
  isActive: boolean
  priceMonthly: number | null
  priceQuarterly: number | null
  priceQuadrimester: number | null
  priceSemiannual: number | null
  priceAnnual: number | null
}

export type BackofficeSubscriptionChangeOrderOverrideStatus = "not_required" | "pending" | "approved"
export type BackofficeSubscriptionChangeOrderStatus = "draft" | "awaiting_payment" | "applied" | "canceled"

export interface BackofficeSubscriptionChangeOrderRecord {
  id: string
  masterProfileId: string
  status: BackofficeSubscriptionChangeOrderStatus
  targetProductId: string
  targetProductName: string
  targetCycle: BackofficeAdhesionBillingCycle
  listAmount: number
  proratedAmount: number
  overrideAmount: number | null
  overrideStatus: BackofficeSubscriptionChangeOrderOverrideStatus
  overrideApprovedByProfileId: string | null
  chargeAmount: number
  asaasPaymentId: string | null
  asaasAccount: AsaasAccount
  paymentInvoiceUrl: string | null
  createdAt: Date
}

export interface CreateBackofficeSubscriptionChangeOrderData {
  masterProfileId: string
  currentProductId: string | null
  currentCycle: BackofficeAdhesionBillingCycle | null
  currentChargedAmount: number | null
  currentPeriodEnd: Date | null
  targetProductId: string
  targetCycle: BackofficeAdhesionBillingCycle
  listAmount: number
  proratedAmount: number
  overrideAmount: number | null
  overrideStatus: BackofficeSubscriptionChangeOrderOverrideStatus
  overrideApprovedByProfileId: string | null
  overrideApprovedAt: Date | null
  chargeAmount: number
  createdByBackofficeUserId: string | null
}

export interface AttachSubscriptionChangeOrderPaymentData {
  asaasPaymentId: string
  asaasAccount: AsaasAccount
  paymentInvoiceUrl: string | null
}

/**
 * Achado codex/cursor[bot] no PR #1167: timeline própria do módulo
 * (`BackofficeSubscriptionChangeOrderEvent`), nunca `logSubscriptionChange`/
 * `SubscriptionChangeLog` — ver Backoffice Module Isolation em agents.md.
 */
export interface LogSubscriptionChangeOrderEventData {
  changeOrderId: string
  changeType: string
  eventType?: SubscriptionLifecycleEvent | null
  actorProfileId?: string | null
  payload?: unknown
}

/** Evento de baixa externa de uma ordem já aplicada (fonte da fatura exibida no backoffice). */
export interface ExternallyPaidChangeOrderEvent {
  changeOrderId: string
  targetProductName: string
  chargeAmount: number
  paymentId: string | null
  /** `payload.externalPayment` bruto do evento; quem lê valida a forma. */
  payload: unknown
  createdAt: Date
}

export const CHANGE_ORDER_PAID_EXTERNALLY_EVENT = "subscription_change_order_paid_externally"

export interface IBackofficeSubscriptionChangeOrderRepository {
  findMasterContext(masterProfileId: string): Promise<ChangeOrderMasterContext | null>
  findTargetProduct(productId: string): Promise<ChangeOrderTargetProduct | null>
  create(data: CreateBackofficeSubscriptionChangeOrderData): Promise<BackofficeSubscriptionChangeOrderRecord>
  findById(id: string): Promise<BackofficeSubscriptionChangeOrderRecord | null>
  approveOverride(
    id: string,
    approverProfileId: string
  ): Promise<BackofficeSubscriptionChangeOrderRecord>
  /** G2: persiste o customer recém-criado — SEMPRE na conta primary (DA6). */
  updateMasterAsaasCustomer(masterProfileId: string, customerId: string): Promise<void>
  /** G2: anexa a cobrança gerada e transiciona `draft` → `awaiting_payment`. */
  attachPayment(
    id: string,
    data: AttachSubscriptionChangeOrderPaymentData
  ): Promise<BackofficeSubscriptionChangeOrderRecord>
  /**
   * G3: transição atômica `awaiting_payment` → `applied` + entitlement real
   * (ProfileSubscription). `null` quando a ordem não estava em
   * `awaiting_payment` no momento do UPDATE (idempotência sob corrida —
   * outra entrega do mesmo webhook já aplicou, ou a ordem foi cancelada).
   */
  applyChangeOrder(id: string): Promise<BackofficeSubscriptionChangeOrderRecord | null>
  /**
   * Achado cursor[bot] no PR #1167 (rodada 2): mesma transição atômica de
   * `applyChangeOrder`, mas partindo de `draft` (nunca existe cobrança
   * quando `chargeAmount === 0` — Asaas rejeita `value <= 0`).
   */
  applyFreeChangeOrder(id: string): Promise<BackofficeSubscriptionChangeOrderRecord | null>
  /** Timeline própria do módulo — nunca `logSubscriptionChange` (isolamento backoffice). */
  logEvent(data: LogSubscriptionChangeOrderEventData): Promise<void>
  /** Grava o evento e deixa o erro subir: use quando a trilha é a única prova (ex.: baixa externa). */
  recordEvent(data: LogSubscriptionChangeOrderEventData): Promise<void>
  /** Ordens `applied` do master com evento de baixa externa; o mais recente por ordem. */
  listExternallyPaidByMaster(masterProfileId: string): Promise<ExternallyPaidChangeOrderEvent[]>
}
