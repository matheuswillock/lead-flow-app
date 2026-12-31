import { describe, expect, it, mock } from "bun:test"
import type {
  BackofficeAdhesionWithRelations,
  IBackofficeAdhesionRepository,
} from "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/IBackofficeAdhesionRepository"

mock.module("@/lib/asaas", () => ({
  createAsaasClient: mock(() => ({ endpoints: { payments: "https://asaas.test/payments" }, request: mock() })),
  asaasFetch: mock(async () => ({ id: "cus_unused" })),
  asaasApi: { customers: "https://asaas.test/customers" },
}))

const emitPurchaseConfirmedNotification = mock(async (_input: unknown) => {})
mock.module("@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe", () => ({
  emitPurchaseConfirmedNotification,
}))

const { BackofficeAdhesionService } = await import("./BackofficeAdhesionService")

type LedgerEntry = Record<string, unknown>

const externalPayment = {
  reference: "PIX-777",
  proofUrl: "https://cdn.example.com/rec.pdf",
  operatorId: "op-1",
  paidAt: "2026-11-27T16:00:00.000Z",
}

function pendingEntry(index: number, asaasPaymentId: string | null): LedgerEntry {
  return { index, amount: 100, paymentSource: "ASAAS", status: "pending", asaasPaymentId, paidAt: null }
}

function paidEntry(index: number): LedgerEntry {
  return { index, amount: 100, paymentSource: "ASAAS", status: "paid", asaasPaymentId: `pay_${index}`, paidAt: "2026-10-01T00:00:00.000Z" }
}

function makeSetup(ledger: LedgerEntry[], adhesionOverrides: Partial<BackofficeAdhesionWithRelations> = {}) {
  const state = { ledger }
  const adhesion = () =>
    ({
      id: "adh-1",
      status: "pending",
      asaasAccount: "primary",
      createdProfileId: "master-1",
      installmentLedger: state.ledger,
      ...adhesionOverrides,
    }) as unknown as BackofficeAdhesionWithRelations
  const repo = {
    findById: mock(async () => adhesion()),
    findByAsaasPaymentId: mock(async () => null),
    findByLedgerAsaasPaymentId: mock(async () => adhesion()),
    mutateInstallmentLedger: mock(async (_id: string, apply: (raw: unknown) => unknown) => {
      state.ledger = apply(state.ledger) as LedgerEntry[]
      return adhesion()
    }),
    updateStatus: mock(async () => adhesion()),
  }
  const service = new BackofficeAdhesionService(repo as unknown as IBackofficeAdhesionRepository)
  const ensureAccount = mock(async () => {})
  ;(service as any).ensureAccountForPaidAdhesion = ensureAccount
  return { state, repo, service, ensureAccount }
}

const okCancel = () => mock(async () => ({ ok: true as const }))

describe("BackofficeAdhesionService.markInstallmentPaidExternally", () => {
  it("marca a parcela como paga externamente (com a baixa registrada) e cancela a cobrança", async () => {
    const { state, service } = makeSetup([paidEntry(0), pendingEntry(1, "pay_9"), pendingEntry(2, null)])
    const cancelCharge = okCancel()

    const result = await service.markInstallmentPaidExternally({
      adhesionId: "adh-1",
      installment: { chargeId: "pay_9" },
      externalPayment,
      cancelCharge,
    })

    expect(result).toEqual({ ok: true })
    expect(cancelCharge).toHaveBeenCalledTimes(1)
    expect(state.ledger[1]).toMatchObject({
      status: "paid",
      paymentSource: "EXTERNAL",
      paidAt: externalPayment.paidAt,
      externalPayment,
    })
    expect(state.ledger[2]).toMatchObject({ status: "pending" })
  })

  it("só grava a baixa antes de cancelar: a parcela já está marcada quando o cancelamento roda", async () => {
    const { state, service } = makeSetup([pendingEntry(0, "pay_9")])
    let statusDuringCancel: unknown = null

    await service.markInstallmentPaidExternally({
      adhesionId: "adh-1",
      installment: { chargeId: "pay_9" },
      externalPayment,
      cancelCharge: async () => {
        statusDuringCancel = state.ledger[0].status
        return { ok: true as const }
      },
    })

    expect(statusDuringCancel).toBe("paid")
  })

  it("devolve a parcela ao estado anterior quando o cancelamento no Asaas falha", async () => {
    const { state, repo, service, ensureAccount } = makeSetup([pendingEntry(0, "pay_9")])

    const result = await service.markInstallmentPaidExternally({
      adhesionId: "adh-1",
      installment: { chargeId: "pay_9" },
      externalPayment,
      cancelCharge: async () => ({ ok: false as const, error: "Não foi possível cancelar a cobrança no Asaas" }),
    })

    expect(result).toEqual({ ok: false, error: "Não foi possível cancelar a cobrança no Asaas" })
    expect(state.ledger[0]).toMatchObject({ status: "pending", provider: "ASAAS", externalId: "pay_9", paidAt: null })
    expect(state.ledger[0]).not.toHaveProperty("externalPayment")
    expect(repo.updateStatus).not.toHaveBeenCalled()
    expect(ensureAccount).not.toHaveBeenCalled()
  })

  it("recusa parcela já paga e parcela inexistente sem cancelar a cobrança", async () => {
    const { service } = makeSetup([paidEntry(0)])
    const cancelCharge = okCancel()

    const paid = await service.markInstallmentPaidExternally({
      adhesionId: "adh-1",
      installment: { chargeId: "pay_0" },
      externalPayment,
      cancelCharge,
    })
    const missing = await service.markInstallmentPaidExternally({
      adhesionId: "adh-1",
      installment: { chargeId: "pay_nao_existe" },
      externalPayment,
      cancelCharge,
    })

    expect(paid).toEqual({ ok: false, error: "Esta fatura já está paga" })
    expect(missing.ok).toBe(false)
    expect(cancelCharge).not.toHaveBeenCalled()
  })

  it("quando é a última parcela pendente, marca a adesão como paga", async () => {
    const { repo, service, ensureAccount } = makeSetup([paidEntry(0), pendingEntry(1, "pay_9")])

    await service.markInstallmentPaidExternally({
      adhesionId: "adh-1",
      installment: { chargeId: "pay_9" },
      externalPayment,
      cancelCharge: okCancel(),
    })

    expect(repo.updateStatus).toHaveBeenCalledWith("adh-1", "paid", {
      paidAt: new Date(externalPayment.paidAt),
    })
    expect(ensureAccount).toHaveBeenCalledTimes(1)
  })

  it("notifica a venda (provedor EXTERNAL) só quando a última parcela fecha a adesão", async () => {
    emitPurchaseConfirmedNotification.mockClear()
    const last = makeSetup([paidEntry(0), pendingEntry(1, "pay_9")])
    await last.service.markInstallmentPaidExternally({
      adhesionId: "adh-1",
      installment: { chargeId: "pay_9" },
      externalPayment,
      cancelCharge: okCancel(),
    })

    expect(emitPurchaseConfirmedNotification).toHaveBeenCalledTimes(1)
    expect(emitPurchaseConfirmedNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        saleOrigin: "adhesion",
        saleId: "adh-1",
        paymentId: "pay_9",
        amountCents: 10000,
        paymentMethod: "EXTERNAL",
        provider: "EXTERNAL",
        confirmedAt: new Date(externalPayment.paidAt),
      })
    )

    emitPurchaseConfirmedNotification.mockClear()
    const notLast = makeSetup([pendingEntry(0, "pay_9"), pendingEntry(1, "pay_10")])
    await notLast.service.markInstallmentPaidExternally({
      adhesionId: "adh-1",
      installment: { chargeId: "pay_9" },
      externalPayment,
      cancelCharge: okCancel(),
    })
    expect(emitPurchaseConfirmedNotification).not.toHaveBeenCalled()
  })

  it("não notifica quando o cancelamento falha e a parcela é revertida", async () => {
    emitPurchaseConfirmedNotification.mockClear()
    const { service } = makeSetup([pendingEntry(0, "pay_9")])

    await service.markInstallmentPaidExternally({
      adhesionId: "adh-1",
      installment: { chargeId: "pay_9" },
      externalPayment,
      cancelCharge: async () => ({ ok: false as const, error: "falhou" }),
    })

    expect(emitPurchaseConfirmedNotification).not.toHaveBeenCalled()
  })

  it("com parcelas ainda pendentes não altera o status da adesão", async () => {
    const { repo, service } = makeSetup([pendingEntry(0, "pay_9"), pendingEntry(1, "pay_10")])

    await service.markInstallmentPaidExternally({
      adhesionId: "adh-1",
      installment: { chargeId: "pay_9" },
      externalPayment,
      cancelCharge: okCancel(),
    })

    expect(repo.updateStatus).not.toHaveBeenCalled()
  })
})

describe("BackofficeAdhesionService.processPaymentWebhook — parcela com baixa externa", () => {
  it("o evento de exclusão da cobrança cancelada pela baixa não reabre a parcela nem revoga acesso", async () => {
    const { state, repo, service } = makeSetup(
      [
        {
          index: 0,
          amount: 100,
          paymentSource: "EXTERNAL",
          status: "paid",
          asaasPaymentId: "pay_9",
          paidAt: externalPayment.paidAt,
          externalPayment,
        },
        pendingEntry(1, "pay_10"),
      ],
      { status: "paid" }
    )

    const result = await service.processPaymentWebhook(
      "PAYMENT_DELETED",
      { id: "pay_9", status: "DELETED" } as never,
      "primary"
    )

    expect(result).toEqual({ processed: true, adhesionId: "adh-1" })
    expect(repo.mutateInstallmentLedger).not.toHaveBeenCalled()
    expect(repo.updateStatus).not.toHaveBeenCalled()
    expect(state.ledger[0]).toMatchObject({ status: "paid", paymentSource: "EXTERNAL" })
  })
})
