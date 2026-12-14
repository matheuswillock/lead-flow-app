import { describe, expect, it, mock } from "bun:test"
import { AdhesionLedgerCutoverUseCase } from "./AdhesionLedgerCutoverUseCase"

const NOW = new Date("2026-12-14T09:00:00.000Z")

describe("AdhesionLedgerCutoverUseCase", () => {
  it("aplica o corte em cada adesão com cobrança viva e soma o resultado", async () => {
    const cutover = mock(async (id: string) => (id === "a" ? { canceled: 2, failed: 0 } : { canceled: 0, failed: 0 }))
    const useCase = new AdhesionLedgerCutoverUseCase({
      repository: { listWithLiveCharges: async () => ["a", "b"] },
      cutover,
    })

    const output = await useCase.execute(NOW)

    expect(output.isValid).toBe(true)
    expect(output.result).toEqual({ checked: 2, canceled: 2, failed: 0 })
    expect(cutover).toHaveBeenCalledWith("a", NOW)
    expect(cutover).toHaveBeenCalledWith("b", NOW)
  })

  it("falha de uma adesão não interrompe as demais e torna o lote inválido para alertar", async () => {
    const cutover = mock(async (id: string) => {
      if (id === "a") throw new Error("provider fora do ar")
      return { canceled: 1, failed: 0 }
    })
    const useCase = new AdhesionLedgerCutoverUseCase({
      repository: { listWithLiveCharges: async () => ["a", "b"] },
      cutover,
    })

    const output = await useCase.execute(NOW)

    expect(output.isValid).toBe(false)
    expect(output.result).toEqual({ checked: 2, canceled: 1, failed: 1 })
    expect(cutover).toHaveBeenCalledTimes(2)
  })

  it("cancelamento não confirmado dentro da adesão também invalida o lote", async () => {
    const useCase = new AdhesionLedgerCutoverUseCase({
      repository: { listWithLiveCharges: async () => ["a"] },
      cutover: async () => ({ canceled: 0, failed: 1 }),
    })

    expect((await useCase.execute(NOW)).isValid).toBe(false)
  })
})
