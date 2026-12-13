import { createAsaasClient, type AsaasAccountId, type AsaasClient } from "@/lib/asaas"
import { resolveAsaasAccount } from "@/lib/asaas/asaas-account"
import type { IAsaasMigrationGateway } from "@/app/api/infra/gateways/asaasMigration/IAsaasMigrationGateway"
import type {
  PaymentProviderMetadata,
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

/**
 * Configuração de runtime completa do adapter: base URL efetiva, conta
 * vinculada e ambiente. Resolvida da fonte única (`resolveAsaasAccount`) por
 * padrão, mas injetável para composição e testes.
 */
export type AsaasProviderRuntimeConfig = ProviderRuntimeConfig & {
  readonly account: AsaasAccountId
  readonly environment: PaymentProviderEnvironment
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

function statusCodeOf(error: unknown): number | undefined {
  return (error as { statusCode?: number } | null)?.statusCode
}

function chargeStatus(raw: unknown): RecurringChargeStatus {
  const status = String(raw ?? "").toUpperCase()
  if (PAID_PAYMENT_STATUSES.has(status)) return "PAID"
  if (OPEN_PAYMENT_STATUSES.has(status)) return "OPEN"
  return "CLOSED"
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
 * Seam provider-neutral para o Asaas durante a coexistência.
 * Os fluxos Legacy continuam usando o gateway diretamente; esta classe não
 * declara capabilities novas até que o contrato transparente seja concluído.
 *
 * O adapter encapsula o gateway legado por uma configuração de runtime completa
 * e validada (baseUrl + binding de conta + ambiente) em vez de um `baseUrl`
 * vazio.
 */
export class AsaasPaymentProvider
  extends PaymentProviderBase<AsaasProviderRuntimeConfig>
  implements RecurringBillingCapability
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
      capabilities: Object.freeze([]),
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
