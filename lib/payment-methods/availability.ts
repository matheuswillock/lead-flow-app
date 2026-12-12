import { CARD_PUBLIC_KEY_SOURCES, type CardPublicKeySource } from "@/lib/payment-provider/card-checkout"
import type { PaymentProviderEnvironment, PaymentProviderKey } from "@/lib/payment-provider/types"

export type BillingType = "PIX" | "CREDIT_CARD"
export type AvailableBillingTypes = BillingType[]

export type CardAvailabilityReason =
  | "AVAILABLE"
  | "PROVIDER_WITHOUT_CARD"
  | "DISABLED_BY_FLAG"
  | "DISABLED_BY_BACKOFFICE"

export interface CardAvailability {
  card: boolean
  reason: CardAvailabilityReason
  availableBillingTypes: AvailableBillingTypes
}

type Env = Record<string, string | undefined>

/** Lê a flag de cartão que o backoffice grava na instância que cobra agora. Falha fechada (false). */
export type CardEnabledReader = (environment: PaymentProviderEnvironment) => Promise<boolean>

const UNAVAILABLE_MESSAGE =
  "O pagamento com cartão de crédito está temporariamente indisponível. Use o PIX."

const CARD_ENABLED_CACHE_TTL_MS = 30_000

export class PaymentMethodUnavailableError extends Error {
  readonly status = 422
  readonly code = "PAYMENT_METHOD_UNAVAILABLE"

  constructor(message: string = UNAVAILABLE_MESSAGE) {
    super(message)
    this.name = "PaymentMethodUnavailableError"
  }
}

function resolveEnvironment(env: Env): PaymentProviderEnvironment | null {
  const configured = env.PAYMENT_PROVIDER_ENVIRONMENT ?? "DEV"
  return configured === "DEV" || configured === "PRODUCTION" ? configured : null
}

function build(card: boolean, reason: CardAvailabilityReason): CardAvailability {
  return { card, reason, availableBillingTypes: card ? ["PIX", "CREDIT_CARD"] : ["PIX"] }
}

/** Provedor que tokeniza o cartão agora e a chave pública que o navegador usa com ele. */
export type CardCheckoutProvider = {
  provider: PaymentProviderKey
  publicKey: string
}

/**
 * Regra pura de "o cartão pode ser oferecido agora?". Exige as três condições: o kill por
 * ambiente (CARD_PAYMENTS_ENABLED) não estar em "false", o dono ter ligado o cartão no
 * backoffice e a instância padrão ter a chave pública de tokenização. Falha fechada.
 */
export function computeCardAvailability(input: {
  cardEnabled: boolean
  publicKey: string | null
  env?: Env
}): CardAvailability {
  const env = input.env ?? process.env
  if (env.CARD_PAYMENTS_ENABLED === "false") return build(false, "DISABLED_BY_FLAG")
  if (!input.cardEnabled) return build(false, "DISABLED_BY_BACKOFFICE")
  if (!resolveEnvironment(env) || !input.publicKey) return build(false, "PROVIDER_WITHOUT_CARD")
  return build(true, "AVAILABLE")
}

/** Instância que cobra agora: a padrão; sem ela, a primeira ligada e sem kill switch. */
function pickActiveConfiguration<T extends { isDefault: boolean; enabled: boolean; killSwitch: boolean }>(
  configurations: readonly T[],
): T | undefined {
  return (
    configurations.find((config) => config.isDefault) ??
    configurations.find((config) => config.enabled && !config.killSwitch) ??
    configurations[0]
  )
}

const cardEnabledCache = new Map<PaymentProviderEnvironment, { value: boolean; expiresAt: number }>()

/**
 * Leitor padrão: flag de cartão da instância que cobra agora, com cache curto; qualquer erro vira
 * "desligado". O repositório é carregado sob demanda para que importar só a regra não puxe o Prisma.
 */
export const readCardEnabledFromConfig: CardEnabledReader = async (environment) => {
  const cached = cardEnabledCache.get(environment)
  if (cached && cached.expiresAt > Date.now()) return cached.value
  try {
    const { paymentProviderConfigRepository } = await import(
      "@/app/api/infra/data/repositories/paymentProviderConfig/PaymentProviderConfigRepository"
    )
    const value = pickActiveConfiguration(await paymentProviderConfigRepository.list(environment))?.cardEnabled === true
    cardEnabledCache.set(environment, { value, expiresAt: Date.now() + CARD_ENABLED_CACHE_TTL_MS })
    return value
  } catch {
    return false
  }
}

/** Esvazia o cache; usado quando o dono altera a flag e nos testes. */
export function clearCardEnabledCache(): void {
  cardEnabledCache.clear()
}

export type CardPublicKeyReader = (
  environment: PaymentProviderEnvironment,
  env: Env,
) => Promise<CardCheckoutProvider | null>

/**
 * Fonte única de "o cartão pode ser oferecido agora?". Vale para todos os checkouts. O dono liga
 * o cartão no backoffice quando o provedor padrão o libera.
 */
export async function resolveCardAvailability(
  env: Env = process.env,
  readCardEnabled: CardEnabledReader = readCardEnabledFromConfig,
  readPublicKey: CardPublicKeyReader = readConfiguredCardPublicKey,
): Promise<CardAvailability> {
  const environment = resolveEnvironment(env)
  if (!environment) return build(false, "PROVIDER_WITHOUT_CARD")
  if (env.CARD_PAYMENTS_ENABLED === "false") return build(false, "DISABLED_BY_FLAG")
  const provider = await readPublicKey(environment, env)
  return computeCardAvailability({
    cardEnabled: await readCardEnabled(environment),
    publicKey: provider?.publicKey ?? null,
    env,
  })
}

/**
 * Provedor e chave pública da instância que cobra agora, para montar o campo de cartão. Quem chama
 * confere antes a disponibilidade (`resolveCardAvailability`); `null` quando não há chave.
 */
export async function readCardCheckoutProvider(env: Env = process.env): Promise<CardCheckoutProvider | null> {
  const environment = resolveEnvironment(env)
  return environment ? readConfiguredCardPublicKey(environment, env) : null
}

/** Chave de tokenização de um provedor específico (o roteador já o escolheu); `null` se for outro. */
export async function readCardPublicKeyFor(
  provider: PaymentProviderKey,
  env: Env = process.env,
): Promise<string | null> {
  const environment = resolveEnvironment(env)
  if (!environment) return null
  const configured = await readConfiguredCardPublicKey(environment, env)
  return configured?.provider === provider ? configured.publicKey : null
}

/** Chave da reserva em env, na ordem do registro; serve quando o banco não responde. */
function readCardPublicKeyFromEnvironment(
  environment: PaymentProviderEnvironment,
  env: Env,
): CardCheckoutProvider | null {
  for (const [provider, source] of Object.entries(CARD_PUBLIC_KEY_SOURCES) as [PaymentProviderKey, CardPublicKeySource][]) {
    const publicKey = source.fromEnvironment(environment, env)
    if (publicKey) return { provider, publicKey }
  }
  return null
}

/**
 * Chave pública da instância que cobra agora: banco primeiro (variável pública, depois credencial
 * cifrada), com reserva em env. `null` quando o provedor dessa instância não tokeniza cartão.
 */
async function readConfiguredCardPublicKey(
  environment: PaymentProviderEnvironment,
  env: Env,
): Promise<CardCheckoutProvider | null> {
  const envFallback = () => readCardPublicKeyFromEnvironment(environment, env)
  let modules: Awaited<ReturnType<typeof loadCredentialModules>>
  try {
    modules = await loadCredentialModules()
  } catch {
    return envFallback()
  }
  let configurations
  try {
    configurations = await modules.paymentProviderConfigRepository.list(environment)
  } catch {
    // Falha de infraestrutura ao consultar a instância padrão (ex.: banco indisponível)
    // não é motivo para derrubar o fallback de env — as duas fontes devem seguir valendo.
    return envFallback()
  }
  const configuration = pickActiveConfiguration(configurations)
  if (!configuration) return envFallback()
  const provider = configuration.provider as PaymentProviderKey
  const source = CARD_PUBLIC_KEY_SOURCES[provider]
  if (!source) return null
  const withProvider = (publicKey: string | null | undefined) =>
    publicKey?.trim() ? { provider, publicKey: publicKey.trim() } : null
  const fromEnvironment = () => source.fromEnvironment(environment, env)
  try {
    const configured = await modules.paymentProviderConfigRepository.readPublicVariable(
      provider,
      environment,
      source.publicVariable(environment),
      configuration.externalAccountContext,
    )
    if (configured?.trim()) return withProvider(configured)
  } catch {
    return withProvider(fromEnvironment())
  }
  try {
    const resolved = await modules.resolveOptionalProviderCredential({
      // Erro de leitura (infra) vira "não cadastrada" e cai no fallback de env; só uma
      // credencial encontrada e corrompida (decifra falha) deve falhar fechado abaixo.
      stored: () => modules.paymentProviderCredentialRepository
        .getEncrypted({
          provider,
          environment,
          externalAccountContext: configuration.externalAccountContext,
          key: source.credentialKey,
        })
        .catch(() => null),
      fromEnvironment: () => fromEnvironment() ?? undefined,
    })
    return withProvider(resolved.value)
  } catch {
    return null
  }
}

function loadCredentialModules() {
  return Promise.all([
    import("@/app/api/infra/data/repositories/paymentProviderConfig/PaymentProviderConfigRepository"),
    import("@/app/api/infra/data/repositories/paymentProviderCredential/PaymentProviderCredentialRepository"),
    import("@/lib/payment-provider/credential-resolver"),
  ]).then(([config, credentials, resolver]) => ({
    paymentProviderConfigRepository: config.paymentProviderConfigRepository,
    paymentProviderCredentialRepository: credentials.paymentProviderCredentialRepository,
    resolveOptionalProviderCredential: resolver.resolveOptionalProviderCredential,
  }))
}

/**
 * Barra a NOVA escolha de cartão. Quem já tem cartão cadastrado (cobrança incremental,
 * recriação de assinatura com o token existente) não é afetado.
 */
export async function assertBillingTypeAllowed(
  billingType: string | null | undefined,
  options: { existingCardSubscriber?: boolean } = {},
  env: Env = process.env,
  readCardEnabled: CardEnabledReader = readCardEnabledFromConfig,
): Promise<void> {
  if (billingType !== "CREDIT_CARD") return
  if (options.existingCardSubscriber) return
  if ((await resolveCardAvailability(env, readCardEnabled)).card) return
  throw new PaymentMethodUnavailableError()
}
