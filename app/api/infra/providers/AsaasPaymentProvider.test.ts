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

  it("declares cancellation and history, never charge creation", () => {
    expect(new AsaasPaymentProvider({} as never, { config }).metadata.capabilities).toEqual(["CHARGE_CANCELLATION", "CHARGE_HISTORY"])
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

describe("AsaasPaymentProvider — histórico de cobranças", () => {
  const config: AsaasProviderRuntimeConfig = {
    baseUrl: "https://sandbox.asaas.com",
    account: "primary",
    environment: "DEV",
    apiKey: "key_test",
  }

  function providerWith(respond: (url: URL) => { status: number; body: unknown }) {
    const urls: URL[] = []
    const client = {
      endpoints: { payments: "https://sandbox.asaas.com/api/v3/payments" },
      async request(endpoint: string) {
        const url = new URL(endpoint)
        urls.push(url)
        const { status, body } = respond(url)
        if (status >= 400) throw Object.assign(new Error("falha"), { statusCode: status })
        return body
      },
    }
    return { provider: new AsaasPaymentProvider({} as never, { config, client: client as never }), urls }
  }

  it("lista todas as páginas do cliente em termos neutros, com valores em centavos", async () => {
    const { provider, urls } = providerWith((url) => {
      const offset = Number(url.searchParams.get("offset"))
      const count = offset === 0 ? 100 : 1
      return {
        status: 200,
        body: {
          totalCount: 101,
          data: Array.from({ length: count }, (_, index) => ({
            id: `pay_${offset + index}`,
            status: "RECEIVED",
            billingType: "CREDIT_CARD",
            value: 99.9,
            dueDate: "2026-09-10",
            externalReference: "pending-action-1",
          })),
        },
      }
    })

    const charges = await provider.listCustomerCharges("cus_1")

    expect(charges).toHaveLength(101)
    expect(charges[0]).toMatchObject({
      externalId: "pay_0",
      status: "PAID",
      method: "CARD",
      amountInCents: 9990,
      dueOn: "2026-09-10",
      reference: "pending-action-1",
    })
    expect(urls.map((url) => url.searchParams.get("customer"))).toEqual(["cus_1", "cus_1"])
  })

  it("traduz cada situação sem deixar vazar o código do provedor", async () => {
    const cases = {
      PENDING: "OPEN",
      OVERDUE: "OVERDUE",
      CONFIRMED: "PAID",
      REFUSED: "REFUSED",
      REFUNDED: "REFUNDED",
      CHARGEBACK_DISPUTE: "IN_REVIEW",
      STATUS_NOVO: "UNKNOWN",
    }
    for (const [status, expected] of Object.entries(cases)) {
      const { provider } = providerWith(() => ({ status: 200, body: { id: "pay_1", status, value: 1 } }))
      const charge = await provider.getCustomerCharge({ externalId: "pay_1", customerId: "cus_1" })
      expect(charge?.status).toBe(expected as never)
    }
    const { provider } = providerWith(() => ({
      status: 200,
      body: { id: "pay_1", status: "PENDING", deleted: true, value: 1 },
    }))
    expect((await provider.getCustomerCharge({ externalId: "pay_1", customerId: "cus_1" }))?.status).toBe("CANCELED")
  })

  it("não devolve cobrança inexistente nem de outro cliente, e propaga outras falhas", async () => {
    const missing = providerWith(() => ({ status: 404, body: {} })).provider
    const foreign = providerWith(() => ({ status: 200, body: { id: "pay_1", customer: "cus_2" } })).provider
    const down = providerWith(() => ({ status: 503, body: {} })).provider
    const query = { externalId: "pay_1", customerId: "cus_1" }

    expect(await missing.getCustomerCharge(query)).toBeNull()
    expect(await foreign.getCustomerCharge(query)).toBeNull()
    await expect(down.getCustomerCharge(query)).rejects.toThrow()
  })
})
