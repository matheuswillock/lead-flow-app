import { describe, expect, it, mock } from "bun:test"
import type { BackofficeAdhesionPayment } from "@prisma/client"
import type { BackofficeAdhesionWithRelations } from "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/IBackofficeAdhesionRepository"
import type { ChargeCancellationResult } from "@/lib/payment-provider/contracts"

mock.module("@sentry/nextjs", () => ({ captureMessage: mock(() => "id"), captureException: mock(() => "id") }))
const emitPurchaseConfirmedNotification = mock(async (_input: unknown) => {})
mock.module("@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe", () => ({
  emitPurchaseConfirmedNotification,
}))

const actualTokenValidation = await import("@/lib/backoffice-adhesions/adhesion-token-validation")
mock.module("@/lib/backoffice-adhesions/adhesion-token-validation", () => ({
  ...actualTokenValidation,
  validateBackofficeAdhesionToken: async () => ({
    status: "valid",
    adhesionId: "adh-1",
    adhesionStatus: "pending",
    expiresAt: null,
  }),
}))

const { BackofficeAdhesionService, NO_DUE_INSTALLMENT_MESSAGE } = await import("./BackofficeAdhesionService")

// Parcela n vence em createdAt + 30n dias: a 1 em 31/10, a 2 em 30/11, a 3 em 30/12.
const CREATED_AT = new Date("2026-10-01T15:00:00.000Z")
const payerInput = { termsAccepted: true as const, fullName: "Maria Souza", email: "maria@example.com", phone: "(11) 99999-9999", cpfCnpj: "123.456.789-09" }

type Entry = Record<string, unknown>

const externalPaid: Entry = { index: 0, amount: 1200, paymentSource: "EXTERNAL", status: "paid", asaasPaymentId: null, paidAt: "2026-10-01T15:00:00.000Z" }
// Registros antigos, gravados antes da generalização: paymentSource ASAAS + asaasPaymentId.
const legacyCharge = (index: number, id: string | null): Entry => ({
  index,
  amount: 990,
  paymentSource: "ASAAS",
  status: "pending",
  asaasPaymentId: id,
  paidAt: null,
})

function makeHarness(
  ledger: Entry[],
  cancel: (externalId: string) => Promise<ChargeCancellationResult>,
  now = new Date("2026-11-05T12:00:00.000Z"),
) {
  const state = {
    adhesion: {
      id: "adh-1",
      status: "pending",
      cycle: "semiannual",
      productId: null,
      fullName: "Maria",
      phone: "11999999999",
      email: "maria@example.com",
      cpfCnpj: "12345678909",
      billingType: "PIX",
      asaasAccount: "primary",
      asaasPaymentId: null,
      createdProfileId: "profile-1",
      createdSupabaseId: "supabase-1",
      installmentLedger: ledger,
      totalAmount: "4170.00",
      monthlyTotalAmount: "695.00",
      monthlyBaseAmount: "695.00",
      monthlyExtraTeamsAmount: "0",
      monthlyExtraUsersAmount: "0",
      extraTeams: 0,
      extraUsers: 0,
      modules: ["crm"],
      lead: { name: "Lead", email: null, cpfCnpj: null },
      createdAt: CREATED_AT,
      expiresAt: new Date("2027-01-30T00:00:00.000Z"),
      paidAt: null,
      quoteSnapshot: null,
      quoteHash: null,
    } as unknown as BackofficeAdhesionWithRelations,
  }
  const current = () => state.adhesion
  const repo = {
    findById: mock(async () => current()),
    findByAsaasPaymentId: mock(async () => null),
    findByLedgerAsaasPaymentId: mock(async () => null),
    findProfileIdByEmail: mock(async () => "profile-1"),
    appendLeadNote: mock(async () => {}),
    mutateInstallmentLedger: mock(async (_id: string, apply: (raw: unknown) => unknown) => {
      state.adhesion = { ...current(), installmentLedger: apply(current().installmentLedger) } as BackofficeAdhesionWithRelations
      return current()
    }),
    updateCheckoutData: mock(async (_id: string, data: Record<string, unknown>) => {
      state.adhesion = { ...current(), ...data } as BackofficeAdhesionWithRelations
      return current()
    }),
    updateStatus: mock(async (_id: string, status: string, dates?: { paidAt?: Date }) => {
      state.adhesion = { ...current(), status, paidAt: dates?.paidAt ?? null } as BackofficeAdhesionWithRelations
      return current()
    }),
    update: mock(async (_id: string, data: Record<string, unknown>) => {
      state.adhesion = { ...current(), ...data } as BackofficeAdhesionWithRelations
      return current()
    }),
    clearPaymentArtifacts: mock(async () => current()),
  }
  const productRepo = {
    findDefaultByFeatureSlugWithPaymentRules: mock(async () => ({ id: "prod-1", isActive: true, paymentRules: [] })),
    findByIdWithPaymentRules: mock(async () => null),
    findDefaultByFeatureSlug: mock(async () => null),
  }
  let createdPayment: BackofficeAdhesionPayment | null = null
  const pixPayments = {
    createPixPayment: mock(async (input: { amountCents: number; ledgerInstallmentIndexes?: number[] }) => {
      createdPayment = {
        id: "pay-1",
        adhesionId: "adh-1",
        amountCents: input.amountCents,
        status: "pending",
        provider: "OUTRO_PSP",
        providerEnvironment: "PRODUCTION",
        providerExternalId: "ch_outro_1",
        ledgerInstallmentIndexes: input.ledgerInstallmentIndexes ?? [],
        paymentInstructions: { brCode: "000201", brCodeBase64: "AAA", expiresAt: "2026-12-30T12:30:00.000Z" },
      } as unknown as BackofficeAdhesionPayment
      return createdPayment
    }),
    findLatest: mock(async () => null),
    hasLivePendingPix: mock(async () => false),
    findById: mock(async () => createdPayment),
    markConfirmed: mock(async () => ({ ...createdPayment!, status: "confirmed" })),
    markCompleted: mock(async () => null),
    markNeedsReview: mock(async () => null),
    supersedePending: mock(async () => 0),
  }
  const cancelCharge = mock(cancel)
  const resolveChargeCancellation = mock((_selection: { provider: string; externalAccountContext: string }) => ({
    closeIssuedCharge: ({ externalId }: { externalId: string }) => cancelCharge(externalId),
  }))
  const service = new BackofficeAdhesionService(
    repo as never,
    productRepo as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    pixPayments as never,
    undefined,
    resolveChargeCancellation as never,
    () => now,
  )
  const ensureAccount = mock(async () => undefined)
  ;(service as unknown as { ensureAccountForPaidAdhesion: unknown }).ensureAccountForPaidAdhesion = ensureAccount
  return { state, repo, pixPayments, cancelCharge, resolveChargeCancellation, service, ensureAccount }
}

const canceled = async (): Promise<ChargeCancellationResult> => ({ outcome: "CANCELED" })

describe("corte das parcelas do ledger no vencimento", () => {
  it("antes do vencimento a cobrança emitida segue liquidável no provider de origem", async () => {
    const harness = makeHarness([externalPaid, legacyCharge(1, "pay_1")], canceled)

    await harness.service.cutoverDueLedgerCharges("adh-1", new Date("2026-10-30T12:00:00.000Z"))

    expect(harness.cancelCharge).not.toHaveBeenCalled()
    expect(harness.state.adhesion.installmentLedger as unknown).toEqual([externalPaid, legacyCharge(1, "pay_1")])
  })

  it("no vencimento cancela pelo adapter da conta de origem e libera a parcela para o provider ativo", async () => {
    const harness = makeHarness([externalPaid, legacyCharge(1, "pay_1"), legacyCharge(2, "pay_2")], canceled)

    const result = await harness.service.cutoverDueLedgerCharges("adh-1", new Date("2026-10-31T09:00:00.000Z"))

    expect(result).toEqual({ canceled: 1, failed: 0 })
    expect(harness.resolveChargeCancellation).toHaveBeenCalledWith({ provider: "ASAAS", externalAccountContext: "primary" })
    expect(harness.cancelCharge).toHaveBeenCalledTimes(1)
    expect(harness.cancelCharge).toHaveBeenCalledWith("pay_1")
    const [, first, second] = harness.state.adhesion.installmentLedger as Entry[]
    expect(first).toMatchObject({ status: "pending", provider: null, externalId: null })
    expect(second).toMatchObject({ status: "pending", provider: "ASAAS", externalId: "pay_2" })
  })

  it("cancela na conta em que a adesão nasceu (C33), nunca numa conta fixa", async () => {
    const harness = makeHarness([externalPaid, legacyCharge(1, "pay_1")], canceled)
    harness.state.adhesion = { ...harness.state.adhesion, asaasAccount: "legacy" } as typeof harness.state.adhesion

    await harness.service.cutoverDueLedgerCharges("adh-1", new Date("2026-11-02T12:00:00.000Z"))

    expect(harness.resolveChargeCancellation).toHaveBeenCalledWith({ provider: "ASAAS", externalAccountContext: "legacy" })
  })

  it("cobrança paga no provider de origem não é cancelada nem liberada para nova cobrança", async () => {
    const harness = makeHarness([externalPaid, legacyCharge(1, "pay_1")], async () => ({
      outcome: "ALREADY_PAID",
      amountInCents: 99000,
      paidAt: "2026-10-31",
    }))

    const result = await harness.service.cutoverDueLedgerCharges("adh-1", new Date("2026-11-02T12:00:00.000Z"))

    expect(result).toEqual({ canceled: 0, failed: 0 })
    expect((harness.state.adhesion.installmentLedger as Entry[])[1]).toEqual(legacyCharge(1, "pay_1"))
  })

  it("cancelamento sem confirmação mantém a cobrança na parcela (nada é reemitido)", async () => {
    const harness = makeHarness([externalPaid, legacyCharge(1, "pay_1")], async () => {
      throw new Error("Cancelamento da cobrança não confirmado pelo provedor")
    })

    const result = await harness.service.cutoverDueLedgerCharges("adh-1", new Date("2026-11-02T12:00:00.000Z"))

    expect(result).toEqual({ canceled: 0, failed: 1 })
    expect((harness.state.adhesion.installmentLedger as Entry[])[1]).toEqual(legacyCharge(1, "pay_1"))
  })
})

describe("parcela vencida cobrada pelo provider ativo no checkout interno", () => {
  it("cancela a cobrança vencida de origem e cobra só as parcelas vencidas pelo provider ativo", async () => {
    const harness = makeHarness([externalPaid, legacyCharge(1, "pay_1"), legacyCharge(2, "pay_2")], canceled)

    await harness.service.createPixCheckout("token", payerInput, "parcela-key")

    expect(harness.cancelCharge).toHaveBeenCalledWith("pay_1")
    expect(harness.cancelCharge).not.toHaveBeenCalledWith("pay_2")
    expect(harness.pixPayments.createPixPayment).toHaveBeenCalledTimes(1)
    expect(harness.pixPayments.createPixPayment.mock.calls[0][0]).toMatchObject({
      adhesionId: "adh-1",
      amountCents: 99000,
      ledgerInstallmentIndexes: [1],
    })
  })

  it("sem parcela vencida não emite cobrança: a de origem ainda vale até o vencimento", async () => {
    const harness = makeHarness([externalPaid, legacyCharge(1, "pay_1")], canceled, new Date("2026-10-20T12:00:00.000Z"))

    await expect(harness.service.createPixCheckout("token", payerInput, "k")).rejects.toThrow(NO_DUE_INSTALLMENT_MESSAGE)
    expect(harness.cancelCharge).not.toHaveBeenCalled()
    expect(harness.pixPayments.createPixPayment).not.toHaveBeenCalled()
  })

  it("se o cancelamento de origem não confirma, não cobra de novo (sem cobrança dupla)", async () => {
    const harness = makeHarness([externalPaid, legacyCharge(1, "pay_1")], async () => {
      throw new Error("Cancelamento da cobrança não confirmado pelo provedor")
    })

    await expect(harness.service.createPixCheckout("token", payerInput, "k")).rejects.toThrow(NO_DUE_INSTALLMENT_MESSAGE)
    expect(harness.pixPayments.createPixPayment).not.toHaveBeenCalled()
  })

  it("confirmação do provider ativo quita as parcelas cobradas com { provider, externalId } e fecha a adesão", async () => {
    const harness = makeHarness([externalPaid, legacyCharge(1, null)], canceled)
    await harness.service.createPixCheckout("token", payerInput, "k")

    await harness.service.markPaidFromProvider("adh-1", {
      paidAt: new Date("2026-11-05T12:10:00.000Z"),
      providerPaymentId: "ch_outro_1",
      adhesionPaymentId: "pay-1",
      amountInCents: 99000,
    })

    expect((harness.state.adhesion.installmentLedger as Entry[])[1]).toMatchObject({
      status: "paid",
      paymentSource: "PROVIDER",
      provider: "OUTRO_PSP",
      externalId: "ch_outro_1",
      paidAt: "2026-11-05T12:10:00.000Z",
    })
    expect(harness.state.adhesion.status).toBe("paid")
    expect(harness.pixPayments.markCompleted).toHaveBeenCalledWith("pay-1")
  })
})

describe("webhook da cobrança de origem depois do corte", () => {
  it("exclusão de uma cobrança já desligada da parcela não reabre nem cancela a adesão", async () => {
    const harness = makeHarness([legacyCharge(0, null)], canceled)

    const result = await harness.service.processPaymentWebhook(
      "PAYMENT_DELETED",
      { id: "pay_old", status: "DELETED", externalReference: "backoffice-adhesion-42de0089-2109-405c-b413-4c133132b490-installment-0" } as never,
      "primary",
    )

    expect(result).toEqual({ processed: true, adhesionId: "adh-1" })
    expect(harness.repo.updateStatus).not.toHaveBeenCalled()
  })
})
