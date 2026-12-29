import { createAsaasClient, type AsaasAccountId, type AsaasClient } from "@/lib/asaas"
import { resolveAsaasAccount } from "@/lib/asaas/asaas-account"
import type { IAsaasMigrationGateway } from "@/app/api/infra/gateways/asaasMigration/IAsaasMigrationGateway"
import type {
  ChargeCancellationCapability,
  ChargeCancellationResult,
  ChargeHistoryCapability,
  PaymentProviderMetadata,
  ProviderCharge,
  ProviderChargeMethod,
  ProviderChargeStatus,
  RecurrenceSnapshot,
  RecurringBillingCapability,
  RecurringCharge,
  RecurringChargeStatus,
} from "@/lib/payment-provider/contracts"
import { PaymentProviderError } from "@/lib/payment-provider/errors"
import type { PaymentProviderEnvironment } from "@/lib/payment-provider/types"
import {
  PaymentProviderBase,
  type PaymentProviderDependencies,
  type ProviderRuntimeConfig,
} from "./PaymentProviderBase"

/** Conta Asaas cujo tráfego este adapter encapsula por padrão. */
const DEFAULT_ASAAS_ACCOUNT: AsaasAccountId = "primary"

/** Hosts Asaas conhecidos e o ambiente que cada um implica. */
const ASAAS_ENVIRONMENT_BY_HOST: Readonly<Record<string, PaymentProviderEnvironment>> = {
  "www.asaas.com": "PRODUCTION",
  "api.asaas.com": "PRODUCTION",
  "sandbox.asaas.com": "DEV",
}

const ASAAS_ACCOUNTS: readonly AsaasAccountId[] = ["primary", "legacy"]

/** Só estes são cancelados; qualquer outro (análise, estorno, chargeback…) bloqueia o corte. */
const ASAAS_CANCELLABLE_STATUSES = new Set(["PENDING", "OVERDUE"])

type AsaasPaymentSnapshot = {
  readonly deleted?: boolean
  readonly status?: string
  readonly value?: number
  readonly paymentDate?: string | null
}

/**
 * Configuração de runtime completa do adapter: base URL efetiva, conta
 * vinculada e ambiente. Resolvida da fonte única (`resolveAsaasAccount`) por
 * padrão, mas injetável para composição e testes.
 */
export type AsaasProviderRuntimeConfig = ProviderRuntimeConfig & {
  readonly account: AsaasAccountId
  readonly environment: PaymentProviderEnvironment
  readonly apiKey?: string
}

export type AsaasProviderOptions = {
  readonly config?: AsaasProviderRuntimeConfig
  readonly dependencies?: PaymentProviderDependencies
  /** Cliente HTTP da conta; injetável em teste. Padrão: o cliente da conta da configuração. */
  readonly client?: Pick<AsaasClient, "endpoints" | "request">
}

const PAID_PAYMENT_STATUSES = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"])
const OPEN_PAYMENT_STATUSES = new Set(["PENDING", "OVERDUE", "AWAITING_RISK_ANALYSIS"])
const ENDED_SUBSCRIPTION_STATUSES = new Set(["INACTIVE", "EXPIRED", "CANCELED", "CANCELLED"])
const CHARGES_PAGE_SIZE = 100
const MAX_CHARGE_PAGES = 20
const MAX_CUSTOMER_CHARGE_PAGES = 30

const CHARGE_HISTORY_STATUS: Readonly<Record<string, ProviderChargeStatus>> = {
  PENDING: "OPEN",
  AWAITING_RISK_ANALYSIS: "OPEN",
  OVERDUE: "OVERDUE",
  DUNNING_REQUESTED: "OVERDUE",
  RECEIVED: "PAID",
  CONFIRMED: "PAID",
  RECEIVED_IN_CASH: "PAID",
  DUNNING_RECEIVED: "PAID",
  REFUSED: "REFUSED",
  REFUNDED: "REFUNDED",
  REFUND_REQUESTED: "IN_REVIEW",
  REFUND_IN_PROGRESS: "IN_REVIEW",
  CHARGEBACK_REQUESTED: "IN_REVIEW",
  CHARGEBACK_DISPUTE: "IN_REVIEW",
  AWAITING_CHARGEBACK_REVERSAL: "IN_REVIEW",
}

const CHARGE_HISTORY_METHOD: Readonly<Record<string, ProviderChargeMethod>> = {
  PIX: "PIX",
  CREDIT_CARD: "CARD",
  BOLETO: "BOLETO",
}

function statusCodeOf(error: unknown): number | undefined {
  return (error as { statusCode?: number } | null)?.statusCode
}

function chargeStatus(raw: unknown): RecurringChargeStatus {
  const status = String(raw ?? "").toUpperCase()
  if (PAID_PAYMENT_STATUSES.has(status)) return "PAID"
  if (OPEN_PAYMENT_STATUSES.has(status)) return "OPEN"
  return "CLOSED"
}

function toCents(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const amount = Number(value)
  return Number.isFinite(amount) ? Math.round(amount * 100) : null
}

function toProviderCharge(payment: Record<string, any>): ProviderCharge {
  return {
    externalId: String(payment.id),
    displayNumber: textOrNull(payment.invoiceNumber),
    status: payment.deleted ? "CANCELED" : (CHARGE_HISTORY_STATUS[String(payment.status ?? "PENDING")] ?? "UNKNOWN"),
    method: CHARGE_HISTORY_METHOD[String(payment.billingType)] ?? "UNDEFINED",
    amountInCents: toCents(payment.value) ?? 0,
    netAmountInCents: toCents(payment.netValue),
    originalAmountInCents: toCents(payment.originalValue),
    interestInCents: toCents(payment.interestValue),
    description: textOrNull(payment.description),
    createdOn: textOrNull(payment.dateCreated),
    dueOn: textOrNull(payment.dueDate),
    paidOn: textOrNull(payment.clientPaymentDate) ?? textOrNull(payment.paymentDate),
    confirmedOn: textOrNull(payment.confirmedDate),
    installmentNumber: typeof payment.installmentNumber === "number" ? payment.installmentNumber : null,
    reference: textOrNull(payment.externalReference),
    recurrenceId: textOrNull(payment.subscription),
    paymentUrl: textOrNull(payment.invoiceUrl),
    bankSlipUrl: textOrNull(payment.bankSlipUrl),
    receiptUrl:
      textOrNull(payment.transactionReceiptUrl) ?? textOrNull(payment.pixTransaction?.transactionReceiptUrl),
  }
}

function recurrenceStatus(raw: unknown): RecurrenceSnapshot["status"] {
  const status = String(raw ?? "").toUpperCase()
  if (status === "ACTIVE") return "active"
  if (status === "OVERDUE") return "past_due"
  if (ENDED_SUBSCRIPTION_STATUSES.has(status)) return "ended"
  return "unknown"
}

const textOrNull = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null)

function defaultAsaasConfig(): AsaasProviderRuntimeConfig {
  const account = resolveAsaasAccount(DEFAULT_ASAAS_ACCOUNT)
  return {
    baseUrl: account.baseUrl,
    account: DEFAULT_ASAAS_ACCOUNT,
    environment: account.environment === "production" ? "PRODUCTION" : "DEV",
  }
}

/** Configuração completa (com a credencial) da conta dona de uma cobrança. */
function asaasConfigFor(accountId: AsaasAccountId): AsaasProviderRuntimeConfig {
  const account = resolveAsaasAccount(accountId)
  return {
    baseUrl: account.baseUrl,
    account: accountId,
    environment: account.environment === "production" ? "PRODUCTION" : "DEV",
    apiKey: account.apiKey,
  }
}

/** Adapter ligado à conta Asaas dona da cobrança (o contexto de conta gravado com ela). */
export function createAsaasPaymentProviderForAccount(
  gateway: IAsaasMigrationGateway,
  accountId: string,
): AsaasPaymentProvider {
  const account = ASAAS_ACCOUNTS.find((candidate) => candidate === accountId)
  if (!account) throw new PaymentProviderError("CONFIGURATION_INVALID", "Conta Asaas inválida")
  return new AsaasPaymentProvider(gateway, { config: asaasConfigFor(account) })
}

/**
 * Valida e congela a configuração injetada. Espelha o guard do irmão
 * `PaymentProviderConfig`: HTTPS sem credenciais/porta/caminho/query, ambiente
 * fechado e coerência host↔ambiente (para hosts Asaas conhecidos). Retorna uma
 * cópia congelada para que uma config mutável do chamador não retargete o
 * adapter após a construção.
 */
function resolveRuntimeConfig(config: AsaasProviderRuntimeConfig): AsaasProviderRuntimeConfig {
  if (config.environment !== "DEV" && config.environment !== "PRODUCTION") {
    throw new PaymentProviderError("CONFIGURATION_INVALID", "Ambiente Asaas inválido")
  }
  if (!ASAAS_ACCOUNTS.includes(config.account)) {
    throw new PaymentProviderError("CONFIGURATION_INVALID", "Conta Asaas inválida")
  }
  let parsed: URL
  try {
    parsed = new URL(config.baseUrl)
  } catch {
    throw new PaymentProviderError("CONFIGURATION_INVALID", "baseUrl Asaas inválida")
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.port !== "" ||
    parsed.pathname !== "/" ||
    parsed.search !== "" ||
    parsed.hash !== ""
  ) {
    throw new PaymentProviderError("CONFIGURATION_INVALID", "baseUrl Asaas inválida")
  }
  const hostname = parsed.hostname.replace(/\.$/, "")
  if (hostname.length === 0 || hostname.split(".").some((label) => label.length === 0)) {
    throw new PaymentProviderError("CONFIGURATION_INVALID", "baseUrl Asaas inválida")
  }
  const expectedEnvironment = ASAAS_ENVIRONMENT_BY_HOST[hostname]
  if (expectedEnvironment && expectedEnvironment !== config.environment) {
    throw new PaymentProviderError(
      "CONFIGURATION_INVALID",
      "Ambiente Asaas incompatível com a base URL",
    )
  }
  return Object.freeze({ ...config })
}

/**
 * Seam provider-neutral para o Asaas durante a coexistência. O Asaas não emite cobrança nova
 * (decisões 26–28): o adapter só encerra as cobranças dele ainda em aberto, no vencimento.
 * Os fluxos Legacy de migração de conta continuam usando o gateway diretamente.
 *
 * O adapter encapsula o gateway legado por uma configuração de runtime completa
 * e validada (baseUrl + binding de conta + ambiente) em vez de um `baseUrl`
 * vazio.
 */
export class AsaasPaymentProvider
  extends PaymentProviderBase<AsaasProviderRuntimeConfig>
  implements ChargeCancellationCapability, ChargeHistoryCapability, RecurringBillingCapability
{
  readonly metadata: PaymentProviderMetadata
  readonly account: AsaasAccountId
  readonly baseUrl: string
  private readonly injectedClient?: Pick<AsaasClient, "endpoints" | "request">

  constructor(
    readonly gateway: IAsaasMigrationGateway,
    options: AsaasProviderOptions = {},
  ) {
    const config = resolveRuntimeConfig(options.config ?? defaultAsaasConfig())
    super("ASAAS", config.environment, config, options.dependencies)
    this.account = config.account
    this.baseUrl = config.baseUrl
    this.injectedClient = options.client
    this.metadata = Object.freeze({
      key: "ASAAS",
      environment: config.environment,
      capabilities: Object.freeze(["CHARGE_CANCELLATION", "CHARGE_HISTORY"] as const),
    })
  }

  async closeIssuedCharge(input: { readonly externalId: string }): Promise<ChargeCancellationResult> {
    const before = await this.readPayment(input.externalId)
    const settled = describeSettledCharge(before)
    if (settled) return settled
    if (!ASAAS_CANCELLABLE_STATUSES.has(before.status?.toUpperCase() ?? "")) {
      throw new PaymentProviderError("REMOTE_REQUEST_FAILED", "Cobrança em estado que não permite cancelamento")
    }

    try {
      const removal = await this.paymentRequest<AsaasPaymentSnapshot>(input.externalId, "DELETE")
      if (removal.deleted === true) return { outcome: "CANCELED" }
    } catch (error) {
      this.logger.error("Cancelamento recusado pelo provedor; relendo a cobrança", {
        provider: this.key,
        account: this.account,
        code: error instanceof PaymentProviderError ? error.code : "UNKNOWN",
      })
    }

    // Recusa ou resposta sem confirmação: só a releitura decide (paga no meio = liquidar, nunca reemitir).
    const after = describeSettledCharge(await this.readPayment(input.externalId))
    if (after) return after
    throw new PaymentProviderError(
      "REMOTE_REQUEST_FAILED",
      "Cancelamento da cobrança não confirmado pelo provedor",
      true,
    )
  }

  /** 404 lança: a cobrança não está nesta conta e pode seguir pagável em outra. */
  private readPayment(externalId: string): Promise<AsaasPaymentSnapshot> {
    return this.paymentRequest<AsaasPaymentSnapshot>(externalId, "GET")
  }

  private paymentRequest<T>(externalId: string, method: "GET" | "DELETE"): Promise<T> {
    const apiKey = this.config.apiKey
    if (!apiKey) throw new PaymentProviderError("CONFIGURATION_INVALID", "Credencial do provedor ausente")
    return this.requestJson<T>(`/api/v3/payments/${encodeURIComponent(externalId)}`, {
      method,
      headers: { "Content-Type": "application/json", access_token: "$" + apiKey },
    })
  }

  private client(): Pick<AsaasClient, "endpoints" | "request"> {
    return this.injectedClient ?? createAsaasClient(this.account)
  }

  async getRecurrence(recurrenceId: string): Promise<RecurrenceSnapshot | null> {
    const client = this.client()
    let subscription: Record<string, any>
    try {
      subscription = await client.request(`${client.endpoints.subscriptions}/${encodeURIComponent(recurrenceId)}`, {
        method: "GET",
      })
    } catch (error) {
      if (statusCodeOf(error) === 404) return null
      throw error
    }
    return {
      externalId: recurrenceId,
      status: recurrenceStatus(subscription?.status),
      nextDueDate: textOrNull(subscription?.nextDueDate),
      cycle: textOrNull(subscription?.cycle),
      startedAt: textOrNull(subscription?.dateCreated),
      endsAt: textOrNull(subscription?.endDate),
      paymentMethod: subscription?.billingType === "CREDIT_CARD" ? "CARD" : "OTHER",
      storedCardToken: textOrNull(subscription?.creditCard?.creditCardToken),
    }
  }

  async listRecurrenceCharges(recurrenceId: string): Promise<readonly RecurringCharge[]> {
    const client = this.client()
    const charges: RecurringCharge[] = []
    for (let page = 0; page < MAX_CHARGE_PAGES; page += 1) {
      const query = new URLSearchParams({
        subscription: recurrenceId,
        offset: String(page * CHARGES_PAGE_SIZE),
        limit: String(CHARGES_PAGE_SIZE),
      })
      const response = await client.request(`${client.endpoints.payments}?${query.toString()}`, { method: "GET" })
      const items: Array<Record<string, any>> = Array.isArray(response?.data) ? response.data : []
      for (const item of items) {
        if (typeof item?.id !== "string") continue
        charges.push({ externalId: item.id, dueDate: String(item.dueDate ?? ""), status: chargeStatus(item.status) })
      }
      if (items.length < CHARGES_PAGE_SIZE || response?.hasMore === false) return charges
    }
    throw new Error("Recorrência com cobranças demais para listar com segurança")
  }

  async listCustomerCharges(customerId: string): Promise<readonly ProviderCharge[]> {
    const client = this.client()
    const charges: ProviderCharge[] = []
    for (let page = 0; page < MAX_CUSTOMER_CHARGE_PAGES; page += 1) {
      const query = new URLSearchParams({
        customer: customerId,
        offset: String(page * CHARGES_PAGE_SIZE),
        limit: String(CHARGES_PAGE_SIZE),
      })
      const response = await client.request(`${client.endpoints.payments}?${query.toString()}`, { method: "GET" })
      const items: Array<Record<string, any>> = Array.isArray(response?.data) ? response.data : []
      charges.push(...items.filter((item) => typeof item?.id === "string").map(toProviderCharge))
      const total = Number(response?.totalCount)
      const reachedTotal = Number.isFinite(total) && (page + 1) * CHARGES_PAGE_SIZE >= total
      if (items.length < CHARGES_PAGE_SIZE || reachedTotal) return charges
    }
    throw new Error("Cliente com cobranças demais para listar por completo")
  }

  async getCustomerCharge(input: {
    readonly externalId: string
    readonly customerId: string
  }): Promise<ProviderCharge | null> {
    const client = this.client()
    try {
      const payment = await client.request(`${client.endpoints.payments}/${encodeURIComponent(input.externalId)}`, {
        method: "GET",
      })
      if (!payment?.id || (payment.customer && payment.customer !== input.customerId)) return null
      return toProviderCharge(payment)
    } catch (error) {
      if (statusCodeOf(error) === 404) return null
      throw error
    }
  }

  async stopRecurrence(recurrenceId: string): Promise<void> {
    const client = this.client()
    try {
      await client.request(`${client.endpoints.subscriptions}/${encodeURIComponent(recurrenceId)}`, {
        method: "PUT",
        body: JSON.stringify({ status: "INACTIVE" }),
      })
    } catch (error) {
      // Recorrência que o provedor já não conhece não emite mais nada.
      if (statusCodeOf(error) !== 404) throw error
    }
  }

  async cancelCharge(chargeId: string): Promise<boolean> {
    const client = this.client()
    try {
      const response = await client.request(`${client.endpoints.payments}/${encodeURIComponent(chargeId)}`, {
        method: "DELETE",
        suppressLegacy404Alert: true,
      })
      return response?.deleted === true
    } catch (error) {
      const statusCode = statusCodeOf(error)
      if (statusCode === 404) return true
      // O provedor recusa remover cobrança já paga: o chamador consulta e decide.
      if (statusCode === 400) return false
      throw error
    }
  }
}

function describeSettledCharge(payment: AsaasPaymentSnapshot): ChargeCancellationResult | null {
  if (payment.deleted === true) return { outcome: "CANCELED" }
  if (!PAID_PAYMENT_STATUSES.has(payment.status?.toUpperCase() ?? "")) return null
  return {
    outcome: "ALREADY_PAID",
    amountInCents: typeof payment.value === "number" ? Math.round(payment.value * 100) : null,
    paidAt: payment.paymentDate ?? null,
  }
}
