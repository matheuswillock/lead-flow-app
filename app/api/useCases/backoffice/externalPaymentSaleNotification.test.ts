import { describe, expect, it } from "bun:test"
import { buildChangeOrderSale } from "./externalPaymentSaleNotification"

const base = { buyerEmail: "master@example.com", paidAt: "2026-11-29T12:00:00.000Z" }

describe("buildChangeOrderSale", () => {
  it("usa o chargeAmount da ordem devolvida pelo applyPaidChangeOrder como valor da venda", () => {
    const sale = buildChangeOrderSale({
      ...base,
      asaasPaymentId: "pay_1",
      orderId: "order-1",
      result: { chargeAmount: 49.9 },
    })

    expect(sale.saleOrigin).toBe("subscription_change_order")
    expect(sale.amountCents).toBe(4990)
  })

  it("sem valor na ordem, a venda sai com valor nulo em vez de zero", () => {
    const sale = buildChangeOrderSale({ ...base, asaasPaymentId: "pay_1", orderId: "order-1", result: null })

    expect(sale.amountCents).toBeNull()
  })
})
