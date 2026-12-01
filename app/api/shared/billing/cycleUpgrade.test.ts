import { describe, expect, it } from "bun:test"
import { calculateCycleUpgradeCharge, isCycleUpgrade } from "./cycleUpgrade"

const NOW = new Date("2026-12-01T12:00:00.000Z")
const daysFromNow = (days: number) => new Date(NOW.getTime() + days * 86_400_000)

describe("isCycleUpgrade", () => {
  it("o mensal pode ir para trimestral, quadrimestral, semestral e anual", () => {
    for (const target of ["quarterly", "quadrimester", "semiannual", "annual"]) {
      expect(isCycleUpgrade("monthly", target)).toBe(true)
    }
  })

  it("o anual não tem upgrade", () => {
    for (const target of ["monthly", "quarterly", "quadrimester", "semiannual", "annual"]) {
      expect(isCycleUpgrade("annual", target)).toBe(false)
    }
  })

  it("nunca é downgrade nem o mesmo prazo", () => {
    expect(isCycleUpgrade("semiannual", "quarterly")).toBe(false)
    expect(isCycleUpgrade("quarterly", "monthly")).toBe(false)
    expect(isCycleUpgrade("quarterly", "quarterly")).toBe(false)
  })

  it("prazo desconhecido ou ausente não é upgrade", () => {
    expect(isCycleUpgrade(null, "annual")).toBe(false)
    expect(isCycleUpgrade("monthly", "weekly")).toBe(false)
    expect(isCycleUpgrade("YEARLY", "annual")).toBe(false)
  })
})

describe("calculateCycleUpgradeCharge", () => {
  const base = {
    currentCycle: "monthly" as const,
    currentCycleTotal: 100,
    targetMonths: 12,
    targetTotal: 1000,
    now: NOW,
  }

  it("exemplo do briefing: mensal de R$ 100 com 15 dias sobrando para anual de R$ 1.000 paga R$ 950", () => {
    const charge = calculateCycleUpgradeCharge({ ...base, currentDueDate: daysFromNow(15) })

    expect(charge).toMatchObject({ credit: 50, amountDue: 950, remainingDays: 15 })
  })

  it("o prazo novo começa na confirmação: vencimento = hoje + meses do prazo", () => {
    const charge = calculateCycleUpgradeCharge({ ...base, currentDueDate: daysFromNow(15) })

    expect(charge?.newDueDate.toISOString()).toBe("2027-12-01T12:00:00.000Z")
  })

  it("o crédito nunca passa do prazo atual inteiro", () => {
    const charge = calculateCycleUpgradeCharge({ ...base, currentDueDate: daysFromNow(400) })

    expect(charge).toMatchObject({ credit: 100, amountDue: 900, remainingDays: 30 })
  })

  it("sem prazo restante ou sem vencimento não há upgrade a cobrar", () => {
    expect(calculateCycleUpgradeCharge({ ...base, currentDueDate: daysFromNow(-1) })).toBeNull()
    expect(calculateCycleUpgradeCharge({ ...base, currentDueDate: null })).toBeNull()
  })

  it("valor que não sobra para cobrar é recusado em vez de virar cobrança zerada", () => {
    expect(
      calculateCycleUpgradeCharge({ ...base, currentCycleTotal: 2000, targetTotal: 100, currentDueDate: daysFromNow(30) })
    ).toBeNull()
  })

  it("arredonda em centavos", () => {
    const charge = calculateCycleUpgradeCharge({
      ...base,
      currentCycleTotal: 99.9,
      targetTotal: 269.7,
      targetMonths: 3,
      currentDueDate: daysFromNow(7),
    })

    expect(charge?.credit).toBe(23.31)
    expect(charge?.amountDue).toBe(246.39)
  })
})
