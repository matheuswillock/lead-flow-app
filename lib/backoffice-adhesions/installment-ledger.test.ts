import { describe, expect, it } from "bun:test"
import {
  buildAdhesionExternalInvoiceId,
  buildExternalInvoiceRowsFromAdhesion,
  findDueLedgerCharges,
  findDueUnchargedInstallments,
  hasExternalActivation,
  isAdhesionAccountActivated,
  parseAdhesionExternalInvoiceId,
  readInstallmentLedger,
} from "./installment-ledger"

const williamLedger = [
  {
    index: 0,
    amount: 1200,
    status: "paid",
    paymentSource: "EXTERNAL",
    asaasPaymentId: null,
    paidAt: "2026-07-28T22:40:17.000Z",
  },
  {
    index: 1,
    amount: 990,
    status: "pending",
    paymentSource: "ASAAS",
    asaasPaymentId: "pay_fk2mh67gkzvhztg0",
    paidAt: null,
  },
  {
    index: 2,
    amount: 990,
    status: "pending",
    paymentSource: "ASAAS",
    asaasPaymentId: "pay_f5z855b6mq670wxk",
    paidAt: null,
  },
]

describe("installment-ledger", () => {
  it("normaliza entradas do ledger com índice e valores", () => {
    const ledger = readInstallmentLedger([
      { index: 0, amount: 1200, paymentSource: "ASAAS", status: "pending" },
      { index: 1, amount: 990, paymentSource: "ASAAS", status: "pending" },
      { index: 2, amount: 990, paymentSource: "ASAAS", status: "pending" },
    ])
    expect(ledger).toHaveLength(3)
    expect(ledger[0]?.amount).toBe(1200)
    expect(ledger[2]?.amount).toBe(990)
  })

  it("preserva parcelas pagas com arredondamento distinto na última parcela", () => {
    const ledger = readInstallmentLedger([
      { index: 0, amount: 33.33, paymentSource: "ASAAS", status: "pending" },
      { index: 1, amount: 33.33, paymentSource: "ASAAS", status: "pending" },
      { index: 2, amount: 33.34, paymentSource: "ASAAS", status: "pending" },
    ])
    expect(ledger.map((entry) => entry.amount)).toEqual([33.33, 33.33, 33.34])
  })

  it("detecta ativação por parcela EXTERNAL paga", () => {
    expect(hasExternalActivation(williamLedger)).toBe(true)
    expect(
      hasExternalActivation([{ index: 0, amount: 990, paymentSource: "ASAAS", status: "pending" }])
    ).toBe(false)
  })

  it("considera adesão ativada com conta provisionada ou parcela externa paga", () => {
    expect(
      isAdhesionAccountActivated({
        createdProfileId: "profile-1",
        installmentLedger: williamLedger,
      })
    ).toBe(true)

    expect(
      isAdhesionAccountActivated({
        createdProfileId: null,
        installmentLedger: williamLedger,
      })
    ).toBe(true)

    expect(
      isAdhesionAccountActivated({
        createdProfileId: null,
        installmentLedger: [{ index: 0, amount: 990, paymentSource: "ASAAS", status: "pending" }],
      })
    ).toBe(false)
  })

  it("gera fatura sintética para parcela EXTERNAL paga", () => {
    const adhesionId = "42de0089-2109-405c-b413-4c133132b490"
    const rows = buildExternalInvoiceRowsFromAdhesion({
      id: adhesionId,
      productName: "CRM - Radar",
      installmentLedger: williamLedger,
      paidAt: "2026-07-28T22:40:17.000Z",
      createdAt: "2026-07-28T22:40:00.000Z",
    })

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: buildAdhesionExternalInvoiceId(adhesionId, 0),
      source: "adhesion_external",
      statusGroup: "paid",
      value: 1200,
      billingType: "EXTERNAL",
      description: "Adesão CRM - Radar — Parcela 1 (pago externamente)",
    })
  })

  it("faz parse de IDs de fatura externa do ledger", () => {
    const adhesionId = "42de0089-2109-405c-b413-4c133132b490"
    const invoiceId = buildAdhesionExternalInvoiceId(adhesionId, 0)
    expect(parseAdhesionExternalInvoiceId(invoiceId)).toEqual({
      adhesionId,
      index: 0,
    })
    expect(parseAdhesionExternalInvoiceId("pay_123")).toBeNull()
  })
})

describe("entrada do ledger por provider", () => {
  it("lê o registro antigo (paymentSource ASAAS + asaasPaymentId) como cobrança do provider Asaas", () => {
    const [external, legacy, uncharged] = readInstallmentLedger([
      williamLedger[0],
      williamLedger[1],
      { index: 3, amount: 990, paymentSource: "ASAAS", status: "pending", asaasPaymentId: null, paidAt: null },
    ])
    expect(external).toMatchObject({ paymentSource: "EXTERNAL", provider: null, externalId: null })
    expect(legacy).toMatchObject({ paymentSource: "PROVIDER", provider: "ASAAS", externalId: "pay_fk2mh67gkzvhztg0" })
    expect(uncharged).toMatchObject({ paymentSource: "PROVIDER", provider: null, externalId: null })
    expect(legacy).not.toHaveProperty("asaasPaymentId")
  })

  it("lê a entrada nova { provider, externalId } de qualquer provider", () => {
    const [entry] = readInstallmentLedger([
      { index: 0, amount: 50, paymentSource: "PROVIDER", status: "paid", provider: "OUTRO_PSP", externalId: "ch_1", paidAt: "2026-12-01T00:00:00.000Z" },
    ])
    expect(entry).toMatchObject({ provider: "OUTRO_PSP", externalId: "ch_1", status: "paid" })
  })
})

describe("vencimento das parcelas do ledger", () => {
  // Parcela n vence em createdAt + 30n dias (fuso do produto).
  const createdAt = new Date("2026-10-01T15:00:00.000Z")
  const ledger = [
    { index: 0, amount: 1200, paymentSource: "EXTERNAL", status: "paid", asaasPaymentId: null, paidAt: "2026-10-01T15:00:00.000Z" },
    { index: 1, amount: 990, paymentSource: "ASAAS", status: "pending", asaasPaymentId: "pay_1", paidAt: null },
    { index: 2, amount: 990, paymentSource: "ASAAS", status: "pending", asaasPaymentId: "pay_2", paidAt: null },
    { index: 3, amount: 990, paymentSource: "ASAAS", status: "pending", asaasPaymentId: null, paidAt: null },
  ]

  it("antes do vencimento a cobrança emitida continua no provider de origem", () => {
    const dayBeforeDue = new Date("2026-10-30T12:00:00.000Z")
    expect(findDueLedgerCharges(ledger, createdAt, dayBeforeDue)).toEqual([])
    expect(findDueUnchargedInstallments(ledger, createdAt, dayBeforeDue)).toEqual([])
  })

  it("no vencimento a cobrança emitida vira candidata ao corte; a seguinte não", () => {
    const dueDay = new Date("2026-10-31T09:00:00.000Z")
    expect(findDueLedgerCharges(ledger, createdAt, dueDay).map((entry) => entry.index)).toEqual([1])
  })

  it("só parcela vencida e sem cobrança viva é cobrada no checkout interno (sem cobrança dupla)", () => {
    const later = new Date("2026-12-30T12:00:00.000Z")
    expect(findDueUnchargedInstallments(ledger, createdAt, later).map((entry) => entry.index)).toEqual([3])
    expect(findDueLedgerCharges(ledger, createdAt, later).map((entry) => entry.index)).toEqual([1, 2])
  })
})
