import { describe, expect, it } from "bun:test"
import { AsaasPaymentProvider, type AsaasProviderRuntimeConfig } from "./AsaasPaymentProvider"

const config: AsaasProviderRuntimeConfig = {
  baseUrl: "https://sandbox.asaas.com",
  account: "legacy",
  environment: "DEV",
}

type Call = { endpoint: string; method: string; body?: string }

function httpError(statusCode: number): Error {
  return Object.assign(new Error(`HTTP ${statusCode}`), { statusCode })
}

function createProvider(respond: (call: Call) => unknown) {
  const calls: Call[] = []
  const client = {
    endpoints: { subscriptions: "https://x/v3/subscriptions", payments: "https://x/v3/payments" } as never,
    async request(endpoint: string, options?: RequestInit) {
      const call = { endpoint, method: options?.method ?? "GET", body: options?.body as string | undefined }
      calls.push(call)
      const result = respond(call)
      if (result instanceof Error) throw result
      return result
    },
  }
  return { provider: new AsaasPaymentProvider({} as never, { config, client }), calls }
}

describe("AsaasPaymentProvider — encerramento da recorrência antiga", () => {
  it("para a emissão inativando a recorrência, sem removê-la (cobranças emitidas ficam)", async () => {
    const { provider, calls } = createProvider(() => ({ id: "sub_1", status: "INACTIVE" }))

    await provider.stopRecurrence("sub_1")

    expect(calls).toEqual([
      { endpoint: "https://x/v3/subscriptions/sub_1", method: "PUT", body: JSON.stringify({ status: "INACTIVE" }) },
    ])
  })

  it("recorrência que o provedor já não conhece conta como parada", async () => {
    const { provider } = createProvider(() => httpError(404))
    await expect(provider.stopRecurrence("sub_1")).resolves.toBeUndefined()
    expect(await provider.getRecurrence("sub_1")).toBeNull()
  })

  it("cancela cobrança em aberto e devolve false quando o provedor recusa (já paga)", async () => {
    const accepted = createProvider(() => ({ deleted: true, id: "pay_1" }))
    expect(await accepted.provider.cancelCharge("pay_1")).toBe(true)
    expect(accepted.calls[0]).toMatchObject({ endpoint: "https://x/v3/payments/pay_1", method: "DELETE" })

    expect(await createProvider(() => httpError(400)).provider.cancelCharge("pay_1")).toBe(false)
    expect(await createProvider(() => httpError(404)).provider.cancelCharge("pay_1")).toBe(true)
    await expect(createProvider(() => httpError(500)).provider.cancelCharge("pay_1")).rejects.toThrow("HTTP 500")
  })

  it("lista as cobranças da recorrência no vocabulário neutro, paginando", async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({ id: `pay_${index}`, status: "RECEIVED", dueDate: "2026-01-01" }))
    const { provider, calls } = createProvider((call) =>
      call.endpoint.includes("offset=0")
        ? { data: firstPage, hasMore: true }
        : {
            data: [
              { id: "pay_open", status: "OVERDUE", dueDate: "2027-01-09" },
              { id: "pay_refund", status: "REFUNDED", dueDate: "2026-12-09" },
            ],
            hasMore: false,
          },
    )

    const charges = await provider.listRecurrenceCharges("sub_1")

    expect(calls).toHaveLength(2)
    expect(calls[0].endpoint).toContain("subscription=sub_1")
    expect(charges).toHaveLength(102)
    expect(charges[0]).toEqual({ externalId: "pay_0", dueDate: "2026-01-01", status: "PAID" })
    expect(charges.slice(100)).toEqual([
      { externalId: "pay_open", dueDate: "2027-01-09", status: "OPEN" },
      { externalId: "pay_refund", dueDate: "2026-12-09", status: "CLOSED" },
    ])
  })

  it("lê a recorrência com o cartão guardado", async () => {
    const { provider } = createProvider(() => ({
      id: "sub_1",
      status: "ACTIVE",
      nextDueDate: "2027-02-09",
      cycle: "QUARTERLY",
      billingType: "CREDIT_CARD",
      creditCard: { creditCardToken: "tok_1" },
    }))

    expect(await provider.getRecurrence("sub_1")).toEqual({
      externalId: "sub_1",
      status: "active",
      nextDueDate: "2027-02-09",
      cycle: "QUARTERLY",
      startedAt: null,
      endsAt: null,
      paymentMethod: "CARD",
      storedCardToken: "tok_1",
    })
  })
})
