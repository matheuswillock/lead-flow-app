import { describe, expect, it } from "bun:test"
import { readInstallmentLedger } from "@/lib/backoffice-adhesions/installment-ledger"
import {
  buildExternalPaymentInvoiceId,
  buildExternalPaymentRows,
  parseExternalPaymentInvoiceId,
  resolveExternalPaymentOrigin,
} from "./externalPaymentInvoice"

const externalPayment = {
  reference: "PIX-9",
  proofUrl: "https://cdn.example.com/rec.pdf",
  operatorId: "op-1",
  paidAt: "2026-11-27T16:00:00.000Z",
}

const adhesions = [
  {
    id: "adh-1",
    installmentLedger: [
      { index: 0, amount: 100, paymentSource: "ASAAS", status: "pending", asaasPaymentId: "pay_ledger", paidAt: null },
    ],
  },
]

describe("resolveExternalPaymentOrigin", () => {
  it("identifica a origem pelo externalReference da cobrança", () => {
    const resolve = (externalReference: string) =>
      resolveExternalPaymentOrigin({ externalReference, paymentId: "pay_x", adhesions: [] })

    expect(resolve("pending-action-pa-1")).toEqual({ origin: "pending_action", ownerId: "pa-1" })
    expect(resolve("platform-purchase-pur-1")).toEqual({ origin: "platform_purchase", ownerId: "pur-1" })
    expect(resolve("subscription-change-order-ord-1")).toEqual({ origin: "change_order", ownerId: "ord-1" })
  })

  it("identifica parcela de adesão pelo id da cobrança no ledger", () => {
    expect(
      resolveExternalPaymentOrigin({ externalReference: null, paymentId: "pay_ledger", adhesions })
    ).toEqual({ origin: "adhesion_installment", ownerId: "adh-1" })
  })

  it("devolve null para cobrança sem registro local (ex.: renovação recorrente)", () => {
    expect(
      resolveExternalPaymentOrigin({ externalReference: null, paymentId: "pay_sub", adhesions })
    ).toBeNull()
    expect(
      resolveExternalPaymentOrigin({ externalReference: "outro-prefixo-1", paymentId: null, adhesions })
    ).toBeNull()
  })
})

describe("ids das faturas regularizadas por baixa externa", () => {
  it("faz o round-trip do id e rejeita ids de outra forma", () => {
    const id = buildExternalPaymentInvoiceId("platform-purchase", "pur-1")

    expect(parseExternalPaymentInvoiceId(id)).toEqual({ kind: "platform-purchase", ownerId: "pur-1" })
    expect(parseExternalPaymentInvoiceId("external-payment:outro:x")).toBeNull()
    expect(parseExternalPaymentInvoiceId("pay_123")).toBeNull()
  })
})

describe("buildExternalPaymentRows", () => {
  const purchase = {
    id: "pur-1",
    status: "paid",
    amount: 80,
    description: "Radar self-service",
    productSlug: "radar",
    metadata: { externalPayment },
    createdAt: new Date("2026-11-01T10:00:00.000Z"),
  }

  it("gera a linha da compra paga externamente e da ordem de alteração, com a baixa e o status pago", () => {
    const rows = buildExternalPaymentRows({
      purchases: [purchase],
      orderEvents: [
        {
          changeOrderId: "ord-1",
          targetProductName: "CRM Pro",
          chargeAmount: 150,
          payload: { externalPayment },
          createdAt: new Date("2026-11-02T10:00:00.000Z"),
        },
      ],
    })

    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      id: "external-payment:platform-purchase:pur-1",
      source: "external_payment",
      statusGroup: "paid",
      billingType: "EXTERNAL",
      value: 80,
      paymentDate: externalPayment.paidAt,
      externalPayment,
    })
    expect(rows[1]).toMatchObject({
      id: "external-payment:change-order:ord-1",
      value: 150,
      invoiceKind: "subscription",
    })
  })

  it("ignora compra paga normalmente (sem baixa externa) e compra com baixa mas não paga", () => {
    const rows = buildExternalPaymentRows({
      purchases: [
        { ...purchase, metadata: { teamName: "Time A" } },
        { ...purchase, id: "pur-2", status: "pending" },
      ],
      orderEvents: [],
    })

    expect(rows).toEqual([])
  })
})

describe("readInstallmentLedger preserva a baixa externa da parcela", () => {
  it("mantém externalPayment válido e descarta o incompleto, sem a chave quando ausente", () => {
    const [withPayment, withBroken, plain] = readInstallmentLedger([
      { index: 0, amount: 100, paymentSource: "EXTERNAL", status: "paid", asaasPaymentId: "pay_1", paidAt: externalPayment.paidAt, externalPayment },
      { index: 1, amount: 100, paymentSource: "EXTERNAL", status: "paid", asaasPaymentId: null, paidAt: null, externalPayment: { reference: "" } },
      { index: 2, amount: 100, paymentSource: "ASAAS", status: "pending", asaasPaymentId: null, paidAt: null },
    ])

    expect(withPayment.externalPayment).toEqual(externalPayment)
    expect("externalPayment" in withBroken).toBe(false)
    expect("externalPayment" in plain).toBe(false)
  })
})
