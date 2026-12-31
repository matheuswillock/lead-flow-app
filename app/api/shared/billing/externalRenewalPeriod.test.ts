import { describe, expect, it } from "bun:test"
import { resolveExternalRenewal } from "./externalRenewalPeriod"

const now = new Date("2026-11-29T12:00:00.000Z")
const base = {
  subscriptionStatus: "past_due",
  subscriptionCycle: "MONTHLY",
  currentDueDate: new Date("2026-11-05T00:00:00.000Z"),
  chargeDueDate: new Date("2026-11-05T00:00:00.000Z"),
  now,
}

describe("resolveExternalRenewal (mesma regra da regularização paga)", () => {
  it("soma um ciclo ao vencimento anterior, não à data da baixa", () => {
    expect(resolveExternalRenewal(base)?.nextDueDate.toISOString()).toBe("2026-12-05T00:00:00.000Z")
  })

  it("atraso maior que um ciclo conta da data da baixa, para a conta não continuar vencida", () => {
    const overdue = new Date("2026-08-05T00:00:00.000Z")

    expect(
      resolveExternalRenewal({ ...base, currentDueDate: overdue, chargeDueDate: overdue })?.nextDueDate.toISOString()
    ).toBe("2026-12-29T12:00:00.000Z")
  })

  it("respeita o prazo da assinatura (anual, trimestral) no vocabulário do Asaas", () => {
    expect(
      resolveExternalRenewal({ ...base, subscriptionCycle: "YEARLY" })?.nextDueDate.toISOString()
    ).toBe("2027-11-05T00:00:00.000Z")
    expect(
      resolveExternalRenewal({ ...base, subscriptionCycle: "QUARTERLY" })?.nextDueDate.toISOString()
    ).toBe("2027-02-05T00:00:00.000Z")
  })

  it("sem ciclo conhecido usa a regra legada: 30 dias a partir da baixa", () => {
    expect(
      resolveExternalRenewal({ ...base, subscriptionCycle: null })?.nextDueDate.toISOString()
    ).toBe("2026-12-29T12:00:00.000Z")
  })

  it("sem vencimento anterior parte da data da baixa", () => {
    expect(
      resolveExternalRenewal({ ...base, currentDueDate: null, chargeDueDate: null })?.nextDueDate.toISOString()
    ).toBe("2026-12-29T12:00:00.000Z")
  })

  it("não mexe na assinatura cancelada", () => {
    expect(resolveExternalRenewal({ ...base, subscriptionStatus: "canceled" })).toBeNull()
  })

  it("não avança por fatura mais antiga que o vencimento atual (o ciclo dela já foi coberto)", () => {
    expect(
      resolveExternalRenewal({ ...base, chargeDueDate: new Date("2026-10-05T00:00:00.000Z") })
    ).toBeNull()
  })

  it("avança quando a fatura vence no mesmo dia do vencimento atual, mesmo com horário diferente", () => {
    expect(
      resolveExternalRenewal({
        ...base,
        currentDueDate: new Date("2026-11-05T15:30:00.000Z"),
        chargeDueDate: new Date("2026-11-05T00:00:00.000Z"),
      })
    ).not.toBeNull()
  })
})
