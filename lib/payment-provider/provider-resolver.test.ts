import { describe, expect, it, mock } from "bun:test"
import {
  createChargeCancellationResolver,
  createChargeHistoryResolver,
  createProviderResolver,
} from "./provider-resolver"

const capability = { createPixPayment: mock(), createCardPayment: mock() } as never

describe("createProviderResolver", () => {
  it("resolve o provedor pela chave escolhida pelo roteador", async () => {
    const abacate = mock(async () => capability)
    const outro = mock(async () => capability)
    const resolve = createProviderResolver({ ABACATE_PAY: abacate, ASAAS: outro })

    const resolved = await resolve({ provider: "ABACATE_PAY", environment: "DEV", externalAccountContext: "ctx" })

    expect(resolved).toBe(capability)
    expect(abacate).toHaveBeenCalledWith("DEV", "ctx")
    expect(outro).not.toHaveBeenCalled()
  })

  it("recusa provedor sem implementação registrada, sem cair em outro", async () => {
    const abacate = mock(async () => capability)
    const resolve = createProviderResolver({ ABACATE_PAY: abacate })

    await expect(
      resolve({ provider: "ASAAS", environment: "DEV", externalAccountContext: "ctx" }),
    ).rejects.toThrow("Provedor de pagamento não suportado: ASAAS")
    expect(abacate).not.toHaveBeenCalled()
  })
})

describe("createChargeCancellationResolver", () => {
  const cancellation = { closeIssuedCharge: mock() } as never

  it("resolve quem encerra a cobrança pela chave e conta gravadas nela", () => {
    const factory = mock(() => cancellation)
    const resolve = createChargeCancellationResolver({ OUTRO_PSP: factory } as never)

    expect(resolve({ provider: "OUTRO_PSP" as never, externalAccountContext: "conta-x" })).toBe(cancellation)
    expect(factory).toHaveBeenCalledWith("conta-x")
  })

  it("recusa provider sem cancelamento registrado em vez de fingir que cancelou", () => {
    const resolve = createChargeCancellationResolver({})

    expect(() => resolve({ provider: "ABACATE_PAY", externalAccountContext: "ctx" })).toThrow(
      "Provedor sem cancelamento de cobrança: ABACATE_PAY",
    )
  })
})

describe("createChargeHistoryResolver", () => {
  it("resolve o histórico pela chave e conta do cadastro, inclusive de provedor novo", () => {
    const history = { listCustomerCharges: mock(), getCustomerCharge: mock() } as never
    const factory = mock(() => history)
    const resolve = createChargeHistoryResolver({ OUTRO_PSP: factory } as never)

    expect(resolve({ provider: "OUTRO_PSP" as never, externalAccountContext: "conta-x" })).toBe(history)
    expect(factory).toHaveBeenCalledWith("conta-x")
  })

  it("recusa provedor sem histórico registrado", () => {
    expect(() =>
      createChargeHistoryResolver({})({ provider: "ABACATE_PAY", externalAccountContext: "ctx" }),
    ).toThrow("Provedor sem histórico de cobranças: ABACATE_PAY")
  })
})
