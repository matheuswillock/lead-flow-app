import { describe, expect, it } from "bun:test"
import {
  WHATSAPP_STUDIO_MONTHLY_PRICE,
  isAddonCycleAllowedForSubscription,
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
