import type { AsaasAccountId } from "@/lib/asaas"
import { resolveAsaasAccount } from "@/lib/asaas/asaas-account"
import type { IAsaasMigrationGateway } from "@/app/api/infra/gateways/asaasMigration/IAsaasMigrationGateway"
import type {
  ChargeCancellationCapability,
  ChargeCancellationResult,
  PaymentProviderMetadata,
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

/** Status Asaas de cobrança já liquidada: nunca é cancelada. */
const ASAAS_PAID_STATUSES = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"])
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
}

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
  implements ChargeCancellationCapability
{
  readonly metadata: PaymentProviderMetadata
  readonly account: AsaasAccountId
  readonly baseUrl: string

  constructor(
    readonly gateway: IAsaasMigrationGateway,
    options: AsaasProviderOptions = {},
  ) {
    const config = resolveRuntimeConfig(options.config ?? defaultAsaasConfig())
    super("ASAAS", config.environment, config, options.dependencies)
    this.account = config.account
    this.baseUrl = config.baseUrl
    this.metadata = Object.freeze({
      key: "ASAAS",
      environment: config.environment,
      capabilities: Object.freeze(["CHARGE_CANCELLATION"] as const),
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
}

function describeSettledCharge(payment: AsaasPaymentSnapshot): ChargeCancellationResult | null {
  if (payment.deleted === true) return { outcome: "CANCELED" }
  if (!ASAAS_PAID_STATUSES.has(payment.status?.toUpperCase() ?? "")) return null
  return {
    outcome: "ALREADY_PAID",
    amountInCents: typeof payment.value === "number" ? Math.round(payment.value * 100) : null,
    paidAt: payment.paymentDate ?? null,
  }
}
