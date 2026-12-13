import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { PaymentProviderError } from "@/lib/payment-provider/errors"
import { PaymentProviderBase } from "./PaymentProviderBase"
import { AsaasPaymentProvider, type AsaasProviderRuntimeConfig } from "./AsaasPaymentProvider"

const ASAAS_ENV_KEYS = ["ASAAS_ENV", "ASAAS_URL", "ASAAS_URL_sandbox"] as const

let envSnapshot = new Map<string, string | undefined>()

function withEnv(overrides: Readonly<Record<string, string | undefined>>, run: () => void): void {
  const previous = new Map<string, string | undefined>()
  for (const [key, value] of Object.entries(overrides)) {
    previous.set(key, process.env[key])
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  try {
    run()
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

describe("AsaasPaymentProvider", () => {
  beforeEach(() => {
    envSnapshot = new Map(ASAAS_ENV_KEYS.map((key) => [key, process.env[key]]))
    for (const key of ASAAS_ENV_KEYS) delete process.env[key]
  })

  afterEach(() => {
    for (const [key, value] of envSnapshot) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  it("binds the primary Asaas account and a real base URL", () => {
    const provider = new AsaasPaymentProvider({} as never)

    expect(provider).toBeInstanceOf(PaymentProviderBase)
    expect(provider.key).toBe("ASAAS")
    expect(provider.account).toBe("primary")
    expect(provider.baseUrl).toMatch(/^https:\/\/.+/)
  })

  it("derives the environment from the resolved Asaas account", () => {
    withEnv({ ASAAS_ENV: "sandbox", ASAAS_URL: undefined, ASAAS_URL_sandbox: undefined }, () => {
      expect(new AsaasPaymentProvider({} as never).environment).toBe("DEV")
    })
    withEnv({ ASAAS_ENV: "production", ASAAS_URL: undefined, ASAAS_URL_sandbox: undefined }, () => {
      expect(new AsaasPaymentProvider({} as never).environment).toBe("PRODUCTION")
    })
  })

  it("honours the environment declared in an explicit configuration", () => {
    const provider = new AsaasPaymentProvider({} as never, {
      config: {
        baseUrl: "https://sandbox.asaas.com",
        account: "primary",
        environment: "DEV",
      },
    })

    expect(provider.environment).toBe("DEV")
    expect(provider.metadata.environment).toBe("DEV")
  })

  it("binds an explicitly injected account", () => {
    const provider = new AsaasPaymentProvider({} as never, {
      config: {
        baseUrl: "https://sandbox.asaas.com",
        account: "legacy",
        environment: "DEV",
      },
    })

    expect(provider.account).toBe("legacy")
  })

  it("does not retain a mutable reference to the injected configuration", () => {
    const config = {
      baseUrl: "https://sandbox.asaas.com",
      account: "primary" as const,
      environment: "DEV" as const,
    }
    const provider = new AsaasPaymentProvider({} as never, { config })

    config.baseUrl = "https://evil.example.com"

    expect(provider.baseUrl).toBe("https://sandbox.asaas.com")
  })

  it("classifies configuration failures as CONFIGURATION_INVALID", () => {
    const invalidConfigs: AsaasProviderRuntimeConfig[] = [
      { baseUrl: "  ", account: "primary", environment: "DEV" },
      { baseUrl: "http://sandbox.asaas.com", account: "primary", environment: "DEV" },
      { baseUrl: "https://sandbox.asaas.com/path", account: "primary", environment: "DEV" },
      { baseUrl: "https://user:pass@sandbox.asaas.com", account: "primary", environment: "DEV" },
      { baseUrl: "https://sandbox.asaas.com", account: "primary", environment: "PRODUCTION" },
      { baseUrl: "https://sandbox.asaas.com.", account: "primary", environment: "PRODUCTION" },
      { baseUrl: "https://www.asaas.com.", account: "primary", environment: "DEV" },
      { baseUrl: "https://sandbox..asaas.com", account: "primary", environment: "DEV" },
      { baseUrl: "https://sandbox.asaas.com", account: "primary", environment: "sandbox" as never },
    ]

    for (const config of invalidConfigs) {
      let thrown: unknown
      try {
        new AsaasPaymentProvider({} as never, { config })
      } catch (error) {
        thrown = error
      }
      expect(thrown).toBeInstanceOf(PaymentProviderError)
      expect((thrown as PaymentProviderError).code).toBe("CONFIGURATION_INVALID")
    }
  })

  it("exposes the legacy gateway port untouched and never declares charge creation", () => {
    const gateway = { removeLegacySubscription: async () => ({ deleted: true }) } as never
    const provider = new AsaasPaymentProvider(gateway)

    expect(provider.gateway).toBe(gateway)
    expect(provider.metadata.capabilities).not.toContain("ONE_TIME_PAYMENT")
  })
})

describe("AsaasPaymentProvider.closeIssuedCharge", () => {
  const config: AsaasProviderRuntimeConfig = {
    baseUrl: "https://sandbox.asaas.com",
    account: "primary",
    environment: "DEV",
    apiKey: "key_test",
  }

  function providerWith(responses: Array<{ status: number; body: unknown }>) {
    const calls: Array<{ url: string; method: string; accessToken: string | null }> = []
    const http = async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers)
      calls.push({ url: String(input), method: init?.method ?? "GET", accessToken: headers.get("access_token") })
      const next = responses.shift()
      if (!next) throw new Error("chamada inesperada")
      return new Response(JSON.stringify(next.body), { status: next.status })
    }
    return { provider: new AsaasPaymentProvider({} as never, { config, dependencies: { http } }), calls }
  }

  it("declares the cancellation capability only", () => {
    expect(new AsaasPaymentProvider({} as never, { config }).metadata.capabilities).toEqual(["CHARGE_CANCELLATION"])
  })

  it("cancels a pending charge and only reports CANCELED after the provider confirms the removal", async () => {
    const { provider, calls } = providerWith([
      { status: 200, body: { id: "pay_1", status: "PENDING", value: 99 } },
      { status: 200, body: { id: "pay_1", deleted: true } },
    ])

    await expect(provider.closeIssuedCharge({ externalId: "pay_1" })).resolves.toEqual({ outcome: "CANCELED" })
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "GET https://sandbox.asaas.com/api/v3/payments/pay_1",
      "DELETE https://sandbox.asaas.com/api/v3/payments/pay_1",
    ])
    expect(calls.every((call) => call.accessToken === "$key_test")).toBe(true)
  })

  it("never cancels a charge already paid: reports ALREADY_PAID so it is settled, not re-issued", async () => {
    const { provider, calls } = providerWith([
      { status: 200, body: { id: "pay_1", status: "RECEIVED", value: 99.9, paymentDate: "2026-12-10" } },
    ])

    await expect(provider.closeIssuedCharge({ externalId: "pay_1" })).resolves.toEqual({
      outcome: "ALREADY_PAID",
      amountInCents: 9990,
      paidAt: "2026-12-10",
    })
    expect(calls).toHaveLength(1)
  })

  it("never deletes a charge outside the cancellable statuses (in analysis, refunded…)", async () => {
    const { provider, calls } = providerWith([
      { status: 200, body: { id: "pay_1", status: "AWAITING_RISK_ANALYSIS", value: 10 } },
    ])

    await expect(provider.closeIssuedCharge({ externalId: "pay_1" })).rejects.toBeInstanceOf(PaymentProviderError)
    expect(calls.map((call) => call.method)).toEqual(["GET"])
  })

  it("treats a charge already removed in this account as canceled", async () => {
    const { provider, calls } = providerWith([{ status: 200, body: { id: "pay_1", deleted: true } }])

    await expect(provider.closeIssuedCharge({ externalId: "pay_1" })).resolves.toEqual({ outcome: "CANCELED" })
    expect(calls).toHaveLength(1)
  })

  it("refuses to confirm when the charge is not found in this account (could still be payable elsewhere)", async () => {
    const { provider } = providerWith([{ status: 404, body: { errors: [] } }])

    await expect(provider.closeIssuedCharge({ externalId: "pay_1" })).rejects.toBeInstanceOf(PaymentProviderError)
  })

  it("re-reads the charge when the removal fails: paid in between is ALREADY_PAID, anything else blocks", async () => {
    const paidInBetween = providerWith([
      { status: 200, body: { id: "pay_1", status: "PENDING", value: 10 } },
      { status: 400, body: { errors: [{ code: "invalid_action" }] } },
      { status: 200, body: { id: "pay_1", status: "CONFIRMED", value: 10, paymentDate: null } },
    ])
    await expect(paidInBetween.provider.closeIssuedCharge({ externalId: "pay_1" })).resolves.toEqual({
      outcome: "ALREADY_PAID",
      amountInCents: 1000,
      paidAt: null,
    })

    const stillPending = providerWith([
      { status: 200, body: { id: "pay_1", status: "PENDING", value: 10 } },
      { status: 500, body: {} },
      { status: 200, body: { id: "pay_1", status: "PENDING", value: 10 } },
    ])
    await expect(stillPending.provider.closeIssuedCharge({ externalId: "pay_1" })).rejects.toBeInstanceOf(PaymentProviderError)
  })
})
