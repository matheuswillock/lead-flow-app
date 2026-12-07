import { describe, expect, it } from "bun:test"
import { GRACE_ROLLOUT_UNTIL } from "@/lib/billing/grace-rollout"
import { resolveBillingGraceUntil, resolveMemberProLossGraceUntil } from "./billingGraceWindow"

const END_OF_DEC_9 = "2026-12-10T03:00:00.000Z" // fim do dia 09/12 em Brasília

describe("resolveBillingGraceUntil — virada da carência de 2026-12-06", () => {
  it("quem já estava vencido (vencimento antigo) vai até o fim do dia 09/12", () => {
    const until = resolveBillingGraceUntil({ subscriptionStatus: "past_due", subscriptionNextDueDate: new Date("2026-10-01T12:00:00.000Z") })

    expect(until?.toISOString()).toBe(END_OF_DEC_9)
  })

  it("vencimento dentro dos 5 dias antes da virada também vai até o fim do dia 09/12", () => {
    const until = resolveBillingGraceUntil({ subscriptionStatus: "past_due", subscriptionNextDueDate: new Date("2026-12-03T12:00:00.000Z") })

    expect(until?.toISOString()).toBe(END_OF_DEC_9)
  })

  it("vencimento depois da virada segue vencimento + 5 dias, sem mudança", () => {
    const until = resolveBillingGraceUntil({ subscriptionStatus: "past_due", subscriptionNextDueDate: new Date("2026-12-10T12:00:00.000Z") })

    expect(until?.toISOString()).toBe("2026-12-15T12:00:00.000Z")
  })

  it("past_due sem data de vencimento não pausa: vale até o fim da virada", () => {
    expect(resolveBillingGraceUntil({ subscriptionStatus: "past_due", subscriptionNextDueDate: null })).toEqual(GRACE_ROLLOUT_UNTIL)
  })

  it("outros status não têm carência de cobrança", () => {
    for (const subscriptionStatus of ["active", "trial", "suspended", "canceled", null]) {
      expect(resolveBillingGraceUntil({ subscriptionStatus, subscriptionNextDueDate: new Date("2026-10-01T12:00:00.000Z") })).toBeNull()
    }
  })
})

describe("resolveMemberProLossGraceUntil", () => {
  it("expirou antes da virada: vai até o fim do dia 09/12", () => {
    expect(resolveMemberProLossGraceUntil(new Date("2026-09-01T12:00:00.000Z")).toISOString()).toBe(END_OF_DEC_9)
  })

  it("expira depois da virada: 5 dias depois da expiração", () => {
    expect(resolveMemberProLossGraceUntil(new Date("2026-12-20T12:00:00.000Z")).toISOString()).toBe("2026-12-25T12:00:00.000Z")
  })

  it("antes da virada (relógio de 2026-12-05) a regra normal vale: 5 dias depois da expiração", () => {
    expect(
      resolveMemberProLossGraceUntil(new Date("2026-09-01T12:00:00.000Z"), new Date("2026-12-05T12:00:00.000Z")).toISOString()
    ).toBe("2026-09-06T12:00:00.000Z")
  })
})
