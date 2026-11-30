import { describe, expect, it } from "bun:test"
import { canMarkPaymentPaidExternally } from "./paymentActions"

describe("canMarkPaymentPaidExternally", () => {
  it("aceita cobrança pendente ou vencida", () => {
    expect(canMarkPaymentPaidExternally({ status: "PENDING" })).toBe(true)
    expect(canMarkPaymentPaidExternally({ status: "OVERDUE" })).toBe(true)
  })

  it("recusa cobrança paga, cancelada, reembolsada ou com falha", () => {
    for (const status of ["RECEIVED", "CONFIRMED", "CANCELED", "REFUNDED", "FAILED"]) {
      expect(canMarkPaymentPaidExternally({ status })).toBe(false)
    }
  })
})
