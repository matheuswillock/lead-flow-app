import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import {
  createAbacatePayProvider,
  createAbacatePayProviderRegistry,
  resolvePaymentProviderEnvironment,
} from "./paymentProviderPaymentComposition"
import type { IPaymentProviderCredentialRepository } from "@/app/api/infra/data/repositories/paymentProviderCredential/IPaymentProviderCredentialRepository"
import { encryptProviderCredential } from "@/lib/payment-provider/credential-cipher"

const ENV_KEYS = [
  "PAYMENT_PROVIDER_ENVIRONMENT",
  "ABACATE_PAY_API_KEY",
  "ABACATE_PAY_WEBHOOK_SECRET",
  "ABACATE_PAY_PUBLIC_KEY",
  "ABACATE_PAY_DEV_API_KEY",
  "ABACATE_PAY_DEV_WEBHOOK_SECRET",
  "ABACATE_PAY_DEV_PUBLIC_KEY",
  "ABACATE_PAY_PRODUCTION_API_KEY",
  "ABACATE_PAY_PRODUCTION_WEBHOOK_SECRET",
  "ABACATE_PAY_PRODUCTION_PUBLIC_KEY",
] as const

const saved: Record<string, string | undefined> = {}
const emptyCredentialRepository = {
  getEncrypted: async () => null,
} as unknown as IPaymentProviderCredentialRepository

beforeEach(() => {
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key]
    delete process.env[key]
  }
})

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key]
    else process.env[key] = saved[key]
  }
})

function setProductionSecrets() {
  process.env.ABACATE_PAY_PRODUCTION_API_KEY = "prod-api-key"
  process.env.ABACATE_PAY_PRODUCTION_WEBHOOK_SECRET = "prod-webhook-secret"
}

describe("resolvePaymentProviderEnvironment", () => {
  it("usa DEV quando a variável não está definida", () => {
    expect(resolvePaymentProviderEnvironment()).toBe("DEV")
  })

  it("aceita PRODUCTION", () => {
    process.env.PAYMENT_PROVIDER_ENVIRONMENT = "PRODUCTION"
    expect(resolvePaymentProviderEnvironment()).toBe("PRODUCTION")
  })

  it("rejeita ambiente inválido", () => {
    process.env.PAYMENT_PROVIDER_ENVIRONMENT = "STAGING"
    expect(() => resolvePaymentProviderEnvironment()).toThrow("PAYMENT_PROVIDER_ENVIRONMENT inválido")
  })
})

describe("createAbacatePayProviderRegistry", () => {
  it("registra CARD em PRODUCTION; a disponibilidade exige chave pública", async () => {
    setProductionSecrets()

    const metadata = (await createAbacatePayProviderRegistry("PRODUCTION")).get("ABACATE_PAY", "PRODUCTION")

    expect(metadata?.environment).toBe("PRODUCTION")
    expect(metadata?.capabilities).toContain("PIX")
    expect(metadata?.capabilities).toContain("CARD")
  })

  it("em PRODUCTION com PUBLIC_KEY inclui CARD", async () => {
    setProductionSecrets()
    process.env.ABACATE_PAY_PRODUCTION_PUBLIC_KEY = "prod-public-key"

    const metadata = (await createAbacatePayProviderRegistry("PRODUCTION")).get("ABACATE_PAY", "PRODUCTION")

    expect(metadata?.capabilities).toContain("CARD")
  })

  it("registra o ambiente real e não o DEV", async () => {
    setProductionSecrets()

    const registry = await createAbacatePayProviderRegistry("PRODUCTION")

    expect(registry.get("ABACATE_PAY", "DEV")).toBeNull()
  })
})

describe("createAbacatePayProvider", () => {
  const emptyConfigRepository = { readRuntimeVariables: async () => ({}) }

  it("cria o provider de PRODUCTION sem PUBLIC_KEY", async () => {
    setProductionSecrets()
    await expect(createAbacatePayProvider("PRODUCTION", "test-production", emptyCredentialRepository, emptyConfigRepository)).resolves.toBeDefined()
  })

  it("com PUBLIC_KEY configurada, aceita o webhook autenticado só pelo segredo da URL (Abacate não envia HMAC)", async () => {
    setProductionSecrets()
    process.env.ABACATE_PAY_PRODUCTION_PUBLIC_KEY = "prod-public-key"
    const provider = await createAbacatePayProvider("PRODUCTION", "test-production", emptyCredentialRepository, emptyConfigRepository)

    expect(
      provider.verifyRequest({ rawBody: "{}", signature: null, query: { webhookSecret: "prod-webhook-secret" } }).environment,
    ).toBe("PRODUCTION")
  })

  it("lança quando o segredo API_KEY está ausente", async () => {
    process.env.ABACATE_PAY_PRODUCTION_WEBHOOK_SECRET = "prod-webhook-secret"
    await expect(createAbacatePayProvider("PRODUCTION", "test-production", emptyCredentialRepository, emptyConfigRepository)).rejects.toThrow(
      "Credencial obrigatória do provider não configurada",
    )
  })

  it("lança quando o segredo WEBHOOK_SECRET está ausente", async () => {
    process.env.ABACATE_PAY_PRODUCTION_API_KEY = "prod-api-key"
    await expect(createAbacatePayProvider("PRODUCTION", "test-production", emptyCredentialRepository, emptyConfigRepository)).rejects.toThrow(
      "Credencial obrigatória do provider não configurada",
    )
  })

  describe("duas fontes de credencial: banco tem prioridade sobre env", () => {
    const originalKey = process.env.PAYMENT_PROVIDER_ENCRYPTION_KEY
    const testKey = "7b".repeat(32)

    beforeEach(() => {
      process.env.PAYMENT_PROVIDER_ENCRYPTION_KEY = testKey
    })

    afterEach(() => {
      if (originalKey === undefined) delete process.env.PAYMENT_PROVIDER_ENCRYPTION_KEY
      else process.env.PAYMENT_PROVIDER_ENCRYPTION_KEY = originalKey
    })

    function repositoryWithStoredCredentials(
      stored: Record<string, string>,
    ): IPaymentProviderCredentialRepository {
      return {
        getEncrypted: async ({ key }: { key: string }) =>
          key in stored ? encryptProviderCredential(stored[key]) : null,
      } as unknown as IPaymentProviderCredentialRepository
    }

    it("usa a credencial cadastrada no backoffice (banco) mesmo quando o env também está configurado", async () => {
      setProductionSecrets()
      process.env.ABACATE_PAY_PRODUCTION_PUBLIC_KEY = "env-public-key"
      const repository = repositoryWithStoredCredentials({
        API_KEY: "db-api-key",
        WEBHOOK_SECRET: "db-webhook-secret",
        PUBLIC_KEY: "db-public-key",
      })

      const provider = await createAbacatePayProvider("PRODUCTION", "segunda-instancia", repository, emptyConfigRepository)

      expect((provider as unknown as { config: { apiKey: string } }).config.apiKey).toBe("db-api-key")
      expect((provider as unknown as { config: { webhookSecret: string } }).config.webhookSecret).toBe("db-webhook-secret")
      expect((provider as unknown as { config: { publicKey: string } }).config.publicKey).toBe("db-public-key")
    })

    it("cria o provider de DEV usando apenas credenciais do backoffice, sem exigir env vars nem HMAC signing key", async () => {
      const repository = repositoryWithStoredCredentials({
        API_KEY: "dev-db-api-key",
        WEBHOOK_SECRET: "dev-db-webhook-secret",
        PUBLIC_KEY: "pk_dev_db_public_key",
      })

      const provider = await createAbacatePayProvider("DEV", "abacate-dev", repository, emptyConfigRepository)

      expect((provider as unknown as { config: { apiKey: string } }).config.apiKey).toBe("dev-db-api-key")
      expect((provider as unknown as { config: { webhookSecret: string } }).config.webhookSecret).toBe("dev-db-webhook-secret")
      expect((provider as unknown as { config: { publicKey: string } }).config.publicKey).toBe("pk_dev_db_public_key")
    })

    it("prioriza a credencial salva no backoffice sobre variables legadas e env", async () => {
      setProductionSecrets()
      const repository = repositoryWithStoredCredentials({
        API_KEY: "fresh-db-api-key",
        WEBHOOK_SECRET: "fresh-db-webhook-secret",
        PUBLIC_KEY: "pk_fresh_db",
      })
      const legacyVariablesConfigRepo = {
        readRuntimeVariables: async () => ({
          ABACATE_PAY_PRODUCTION_API_KEY: "stale-var-api-key",
          ABACATE_PAY_PRODUCTION_WEBHOOK_SECRET: "stale-var-webhook-secret",
          ABACATE_PAY_PRODUCTION_PUBLIC_KEY: "pk_stale_var",
        }),
      }

      const provider = await createAbacatePayProvider(
        "PRODUCTION",
        "abacate-production",
        repository,
        legacyVariablesConfigRepo,
      )

      expect((provider as unknown as { config: { apiKey: string } }).config.apiKey).toBe("fresh-db-api-key")
      expect((provider as unknown as { config: { webhookSecret: string } }).config.webhookSecret).toBe("fresh-db-webhook-secret")
      expect((provider as unknown as { config: { publicKey: string } }).config.publicKey).toBe("pk_fresh_db")
    })

    it("cai no env quando a instância não tem credencial cadastrada no banco", async () => {
      setProductionSecrets()
      const repository = repositoryWithStoredCredentials({})

      const provider = await createAbacatePayProvider("PRODUCTION", "sem-credencial-no-banco", repository, emptyConfigRepository)

      expect((provider as unknown as { config: { apiKey: string } }).config.apiKey).toBe("prod-api-key")
      expect((provider as unknown as { config: { webhookSecret: string } }).config.webhookSecret).toBe("prod-webhook-secret")
    })
  })
})
