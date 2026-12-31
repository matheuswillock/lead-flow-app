import { describe, expect, it } from "bun:test"
import {
  WHATSAPP_STUDIO_MONTHLY_PRICE,
  isAddonCycleAllowedForSubscription,
  calculateRemainingFullMonths,
  resolveAllowedAddonCycles,
} from "./addon-cycles"

describe("addon-cycles", () => {
  it("permite apenas mensal quando o ciclo atual é mensal ou ausente", () => {
    const monthly = resolveAllowedAddonCycles("monthly")
    expect(monthly.map((o) => o.cycle)).toEqual(["monthly"])
    expect(monthly[0]?.totalAmount).toBe(59.9)
    expect(monthly[0]?.matchesSubscriptionCycle).toBe(true)

    const fallback = resolveAllowedAddonCycles(null)
    expect(fallback.map((o) => o.cycle)).toEqual(["monthly"])
  })

  it("permite prazos menores ou iguais ao ciclo atual (semestral -> 1m, 3m, 6m; nunca anual)", () => {
    const options = resolveAllowedAddonCycles("semiannual")
    expect(options.map((o) => o.cycle)).toEqual(["monthly", "quarterly", "semiannual"])
    expect(options.map((o) => o.totalAmount)).toEqual([59.9, 179.7, 359.4])
    expect(options[2]?.matchesSubscriptionCycle).toBe(true)

    expect(isAddonCycleAllowedForSubscription("monthly", "semiannual")).toBe(true)
    expect(isAddonCycleAllowedForSubscription("semiannual", "semiannual")).toBe(true)
    expect(isAddonCycleAllowedForSubscription("annual", "semiannual")).toBe(false)
  })

  it("normaliza ciclos legados como YEARLY e QUARTERLY", () => {
    const annual = resolveAllowedAddonCycles("YEARLY", WHATSAPP_STUDIO_MONTHLY_PRICE)
    expect(annual.map((o) => o.cycle)).toEqual(["monthly", "quarterly", "semiannual", "annual"])
    expect(annual[3]?.totalAmount).toBe(718.8)
    expect(annual[3]?.matchesSubscriptionCycle).toBe(true)

    expect(isAddonCycleAllowedForSubscription("semiannual", "QUARTERLY")).toBe(false)
    expect(isAddonCycleAllowedForSubscription("quarterly", "QUARTERLY")).toBe(true)
  })
})

  it("calcula meses fechados restantes até o fim do ciclo atual", () => {
    const now = new Date("2026-12-31T12:00:00.000Z")
    // Faltam 2 meses fechados (jan, fev) quando vence em 2027-03-15
    expect(calculateRemainingFullMonths("2027-03-15T00:00:00.000Z", "quarterly", now)).toEqual({
      remainingMonths: 2,
      maxMonths: 3,
    })
    // Faltam 3 meses fechados quando vence em 2027-04-01 (clamped ao máximo do trimestral = 3)
    expect(calculateRemainingFullMonths("2027-04-01T00:00:00.000Z", "quarterly", now)).toEqual({
      remainingMonths: 3,
      maxMonths: 3,
    })
  })
