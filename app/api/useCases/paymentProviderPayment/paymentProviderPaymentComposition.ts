import { paymentProviderConfigRepository } from "@/app/api/infra/data/repositories/paymentProviderConfig/PaymentProviderConfigRepository"
import { paymentProviderIdentityRepository } from "@/app/api/infra/data/repositories/paymentProviderIdentity/PaymentProviderIdentityRepository"
import { paymentProviderSessionRepository } from "@/app/api/infra/data/repositories/paymentProviderSession/PaymentProviderSessionRepository"
import { platformPurchaseRepository } from "@/app/api/infra/data/repositories/platformPurchase/PlatformPurchaseRepository"
import { profileRepository } from "@/app/api/infra/data/repositories/profile/ProfileRepository"
import { AbacatePayProvider } from "@/app/api/infra/providers/AbacatePayProvider"
import { PaymentProviderConfig } from "@/lib/payment-provider/config"
import type { PaymentQueryCapability } from "@/lib/payment-provider/contracts"
import { PaymentProviderRegistry } from "@/lib/payment-provider/registry"
import { PaymentProviderRouter } from "@/lib/payment-provider/router"
import { createChargeCancellationResolver, createProviderResolver } from "@/lib/payment-provider/provider-resolver"
import type { PaymentProviderEnvironment } from "@/lib/payment-provider/types"
import { PaymentProviderPaymentService } from "@/app/api/services/PaymentProviderPayment/PaymentProviderPaymentService"
import { PaymentProviderPaymentUseCase } from "./PaymentProviderPaymentUseCase"
import { PaymentProviderPostPaymentService } from "@/app/api/services/PaymentProviderPayment/PaymentProviderPostPaymentService"
import { PaymentProviderReconciliationService } from "@/app/api/services/PaymentProviderPayment/PaymentProviderReconciliationService"
import { PaymentProviderMaintenanceService } from "@/app/api/services/PaymentProviderPayment/PaymentProviderMaintenanceService"
import { PaymentProviderRefundUseCase } from "./PaymentProviderRefundUseCase"
import { PaymentProviderMaintenanceUseCase } from "./PaymentProviderMaintenanceUseCase"
import { applyEmailCreditsPaidPurchaseUseCase } from "@/app/api/useCases/email/ApplyEmailCreditsPaidPurchaseUseCase"
import { readAbacatePublicKey } from "@/lib/payment-provider/public-key"
import { paymentProviderCredentialRepository } from "@/app/api/infra/data/repositories/paymentProviderCredential/PaymentProviderCredentialRepository"
import type { IPaymentProviderCredentialRepository } from "@/app/api/infra/data/repositories/paymentProviderCredential/IPaymentProviderCredentialRepository"
import { decryptProviderCredential } from "@/lib/payment-provider/credential-cipher"

const ABACATE_CAPABILITIES = [
  "ONE_TIME_PAYMENT",
  "PIX",
  "CARD",
  "STATUS_QUERY",
  "FULL_REFUND",
  "WEBHOOK",
] as const

export function resolvePaymentProviderEnvironment(): PaymentProviderEnvironment {
  const configured = process.env.PAYMENT_PROVIDER_ENVIRONMENT ?? "DEV"
  if (configured !== "DEV" && configured !== "PRODUCTION") {
    throw new Error("PAYMENT_PROVIDER_ENVIRONMENT inválido")
  }
  return configured
}

function readProviderSecretFromEnvironment(environment: PaymentProviderEnvironment, suffix: string): string | undefined {
  const environmentKey = `ABACATE_PAY_${environment}_${suffix}`
  const value = process.env[environmentKey] ?? process.env[`ABACATE_PAY_${suffix}`]
  return value?.trim() || undefined
}

async function resolveAbacateAccountContext(
  environment: PaymentProviderEnvironment,
  externalAccountContext?: string,
): Promise<string> {
  if (externalAccountContext) return externalAccountContext
  const instance = (await paymentProviderConfigRepository.list(environment)).find(
    (item) => item.provider === "ABACATE_PAY" && item.isDefault,
  )
  return instance?.externalAccountContext ?? `abacate-${environment.toLowerCase()}`
}

async function resolveOptionalAbacateCredential(
  environment: PaymentProviderEnvironment,
  suffix: string,
  externalAccountContext?: string,
  credentialRepository: IPaymentProviderCredentialRepository = paymentProviderCredentialRepository,
  configRepository: Pick<typeof paymentProviderConfigRepository, "readRuntimeVariables"> = paymentProviderConfigRepository,
): Promise<string | null> {
  const context = await resolveAbacateAccountContext(environment, externalAccountContext)
  const stored = await credentialRepository.getEncrypted({
    provider: "ABACATE_PAY",
    environment,
    externalAccountContext: context,
    key: suffix,
  })
  if (stored) {
    return decryptProviderCredential(stored.valueCiphertext, stored.keyId)
  }

  const configuredVariable = (await configRepository.readRuntimeVariables("ABACATE_PAY", environment, context))[
    `ABACATE_PAY_${environment}_${suffix}`
  ]
  if (configuredVariable?.trim()) return configuredVariable.trim()

  return readProviderSecretFromEnvironment(environment, suffix) ?? null
}

// Em PRODUCTION a chave pública só existe depois que a loja tem "Checkout próprio" (cartão)
// liberado. Em DEV ela é sempre obrigatória.
async function readProviderSecret(
  environment: PaymentProviderEnvironment,
  suffix: string,
  externalAccountContext?: string,
  credentialRepository: IPaymentProviderCredentialRepository = paymentProviderCredentialRepository,
  configRepository: Pick<typeof paymentProviderConfigRepository, "readRuntimeVariables"> = paymentProviderConfigRepository,
): Promise<string> {
  const value = await resolveOptionalAbacateCredential(
    environment,
    suffix,
    externalAccountContext,
    credentialRepository,
    configRepository,
  )
  if (!value?.trim()) throw new Error("Credencial obrigatória do provider não configurada")
  return value
}

async function readOptionalProviderSecret(
  environment: PaymentProviderEnvironment,
  suffix: string,
  externalAccountContext?: string,
  credentialRepository: IPaymentProviderCredentialRepository = paymentProviderCredentialRepository,
  configRepository: Pick<typeof paymentProviderConfigRepository, "readRuntimeVariables"> = paymentProviderConfigRepository,
): Promise<string | null> {
  return resolveOptionalAbacateCredential(
    environment,
    suffix,
    externalAccountContext,
    credentialRepository,
    configRepository,
  )
}

export function resolveAbacateCapabilities(environment: PaymentProviderEnvironment) {
  void environment
  return ABACATE_CAPABILITIES
}

export async function createAbacatePayProvider(
  environment: PaymentProviderEnvironment,
  externalAccountContext?: string,
  credentialRepository: IPaymentProviderCredentialRepository = paymentProviderCredentialRepository,
  configRepository: Pick<typeof paymentProviderConfigRepository, "readRuntimeVariables"> = paymentProviderConfigRepository,
): Promise<AbacatePayProvider> {
  const [apiKey, webhookSecret, webhookSecretPrevious, databasePublicKey] = await Promise.all([
    readProviderSecret(environment, "API_KEY", externalAccountContext, credentialRepository, configRepository),
    readProviderSecret(environment, "WEBHOOK_SECRET", externalAccountContext, credentialRepository, configRepository),
    readOptionalProviderSecret(environment, "WEBHOOK_SECRET_PREVIOUS", externalAccountContext, credentialRepository, configRepository),
    readOptionalProviderSecret(environment, "PUBLIC_KEY", externalAccountContext, credentialRepository, configRepository),
  ])
  const publicKey = databasePublicKey ?? readAbacatePublicKey(environment)
  return new AbacatePayProvider(
    PaymentProviderConfig.create({
      apiKey,
      publicKey,
      webhookSecret,
      webhookSecretPrevious,
      // A Abacate não envia assinatura HMAC nos webhooks: a origem é provada só pelo segredo da URL.
      webhookSigningKey: null,
      environment,
      devMode: environment === "DEV",
    }),
  )
}

export async function createAbacatePayProviderRegistry(
  environment: PaymentProviderEnvironment,
): Promise<PaymentProviderRegistry> {
  return new PaymentProviderRegistry([
    {
      metadata: {
        key: "ABACATE_PAY",
        environment,
        capabilities: await resolveAbacateCapabilities(environment),
      },
    },
  ])
}

export async function createPaymentProviderRouter(
  environment: PaymentProviderEnvironment,
): Promise<PaymentProviderRouter> {
  return new PaymentProviderRouter(
    paymentProviderConfigRepository,
    await createAbacatePayProviderRegistry(environment),
  )
}

/** Registro de provedores: o resto do sistema só conhece a chave que o roteador escolheu. */
export const resolvePaymentProvider = createProviderResolver({
  ABACATE_PAY: (environment, externalAccountContext) => createAbacatePayProvider(environment, externalAccountContext),
})

/**
 * Registro de quem encerra uma cobrança já emitida, pela chave e pelo contexto de conta gravados
 * com ela. Provider sem a capacidade não está aqui: a cobrança dele não é cancelada automaticamente.
 */
export const resolveChargeCancellation = createChargeCancellationResolver({
  ASAAS: (externalAccountContext) => ({
    // Import tardio: o gateway de migração só carrega quando há uma cobrança legada a encerrar.
    async closeIssuedCharge(input) {
      const [{ asaasMigrationGateway }, { createAsaasPaymentProviderForAccount }] = await Promise.all([
        import("@/app/api/infra/gateways/asaasMigration/AsaasMigrationGateway"),
        import("@/app/api/infra/providers/AsaasPaymentProvider"),
      ])
      return createAsaasPaymentProviderForAccount(asaasMigrationGateway, externalAccountContext).closeIssuedCharge(input)
    },
  }),
})

async function createUseCase() {
  const environment = resolvePaymentProviderEnvironment()
  const router = await createPaymentProviderRouter(environment)

  const service = new PaymentProviderPaymentService({
    purchases: platformPurchaseRepository,
    profiles: profileRepository,
    router,
    sessions: paymentProviderSessionRepository,
    identities: paymentProviderIdentityRepository,
    environment,
    resolveProvider: resolvePaymentProvider,
  })
  return new PaymentProviderPaymentUseCase(service)
}

export async function getPaymentProviderPaymentUseCase() {
  return createUseCase()
}

export async function getPaymentProviderRefundUseCase(): Promise<PaymentProviderRefundUseCase> {
  const environment = resolvePaymentProviderEnvironment()
  return new PaymentProviderRefundUseCase({
    sessions: paymentProviderSessionRepository,
    refundService: new PaymentProviderPostPaymentService(paymentProviderSessionRepository),
    resolveProvider: (providerEnvironment, externalAccountContext) => {
      if (providerEnvironment !== environment) {
        throw new Error("Ambiente do provider não suportado nesta fase")
      }
      return createAbacatePayProvider(providerEnvironment, externalAccountContext)
    },
  })
}

/** Consulta de status de uma tentativa persistida: resolve o provedor pela chave guardada na tentativa. */
export async function resolvePaymentQueryProvider({
  provider,
  environment: providerEnvironment,
  externalAccountContext,
}: {
  readonly provider: string
  readonly environment: PaymentProviderEnvironment
  readonly externalAccountContext: string
}): Promise<PaymentQueryCapability> {
  if (provider !== "ABACATE_PAY" || providerEnvironment !== resolvePaymentProviderEnvironment()) {
    throw new Error("Provider não suportado nesta fase")
  }
  return createAbacatePayProvider(providerEnvironment, externalAccountContext)
}

export function getPaymentProviderMaintenanceUseCase(): PaymentProviderMaintenanceUseCase {
  const reconciliation = new PaymentProviderReconciliationService({
    sessions: paymentProviderSessionRepository,
    identities: paymentProviderIdentityRepository,
    purchases: platformPurchaseRepository,
  })
  const maintenance = new PaymentProviderMaintenanceService({
    sessions: paymentProviderSessionRepository,
    purchases: {
      findById: platformPurchaseRepository.findById.bind(platformPurchaseRepository),
      markPaidOnceForProvider: platformPurchaseRepository.markPaidOnceForProvider.bind(platformPurchaseRepository),
    },
    reconciliation,
    resolveQueryProvider: resolvePaymentQueryProvider,
    applyEmailCredits: ({ paymentId, checkoutId, productSlug }) =>
      applyEmailCreditsPaidPurchaseUseCase.apply({
        paymentId,
        checkoutId,
        productSlug,
      }),
    now: () => new Date(),
  })
  return new PaymentProviderMaintenanceUseCase(maintenance)
}
