import { beforeEach, describe, expect, it, mock } from "bun:test"

const emitPurchaseConfirmedNotification = mock(async (_input: unknown) => {})
mock.module("@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe", () => ({
  emitPurchaseConfirmedNotification,
}))

let currentAction: any = null

const runInTransactionMock = mock(async (_cb: unknown) => ({ teamId: "team-1" }))
const findApplicableByCheckoutIdMock = mock(async (_checkoutId: string, _account: string) => currentAction)
const findApplicableByIdMock = mock(async (_id: string) => currentAction)
const clearPaymentIdMock = mock(async () => {})
const markFailedMock = mock(async () => {})
const updatePayloadMock = mock(async () => {})

mock.module("@/app/api/infra/data/repositories/pendingAction/PendingActionRepository", () => ({
  pendingActionRepository: {
    findApplicableByCheckoutId: findApplicableByCheckoutIdMock,
    findApplicableById: findApplicableByIdMock,
    runInTransaction: runInTransactionMock,
    clearPaymentId: clearPaymentIdMock,
    markFailed: markFailedMock,
    updatePayload: updatePayloadMock,
  },
}))

mock.module("@/app/api/useCases/billing/MemberProBillingUseCase", () => ({
  memberProBillingUseCase: {
    shouldBypassIncrementalCharge: mock(async () => true),
    getMemberProContext: mock(async () => ({ isActive: false })),
    syncUsageToSubscription: mock(async () => {}),
  },
}))

// O corte da recorrência antiga tem teste próprio; aqui ele não é o assunto (kill switch desligado = no-op).
mock.module("@/app/api/useCases/providerRenewal/legacyAsaasCutoverComposition", () => ({
  createLegacyAsaasRenewalCutover: () => ({ cutOver: async () => {} }),
}))

mock.module("@/lib/asaas", () => ({
  asaasApi: { payments: "https://sandbox.asaas.com/api/v3/payments" },
  asaasFetch: mock(async () => ({ status: "PENDING" })),
  createAsaasClient: () => ({
    endpoints: { payments: "https://sandbox.asaas.com/api/v3/payments" },
    request: mock(async () => ({ status: "PENDING" })),
  }),
}))

const { PendingActionUseCase } = await import("./PendingActionUseCase")

describe("PendingActionUseCase — notificação de compra confirmada", () => {
  beforeEach(() => {
    emitPurchaseConfirmedNotification.mockClear()
    runInTransactionMock.mockClear()
    currentAction = {
      id: "pa-notif-1",
      masterId: "master-1",
      actionType: "create_team",
      status: "pending",
      paymentId: null,
      checkoutId: "chk_1",
      asaasAccount: "primary",
      payload: {
        teamName: "Time Alpha",
        totalCharge: 197,
      },
      master: {
        id: "master-1",
        email: "comprador@corretora.com.br",
        fullName: "Ana Paula",
        phone: "11999990000",
        functions: [],
      },
    }
  })

  it("emite purchase_confirmed ao aplicar ação paga via checkoutSessionId", async () => {
    const useCase = new PendingActionUseCase()
    const output = await useCase.applyPendingActionByCheckout("chk_1", "primary", "pay_123")

    expect(output.isValid).toBe(true)
    expect(emitPurchaseConfirmedNotification).toHaveBeenCalledTimes(1)
    expect(emitPurchaseConfirmedNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        saleOrigin: "pending_action",
        saleId: "pending-action-pa-notif-1",
        paymentId: "pay_123",
        buyerName: "Ana Paula",
        buyerEmail: "comprador@corretora.com.br",
        amountCents: 19700,
        provider: "ASAAS",
      })
    )
  })

  it("não emite purchase_confirmed quando a ação é dispensada (waivedReason)", async () => {
    currentAction.actionType = "add_user"
    const useCase = new PendingActionUseCase()
    const output = await useCase.forceApplyPendingActionWithoutCharge("pa-notif-1", { reason: "cortesia" })

    expect(output.isValid).toBe(true)
    expect(emitPurchaseConfirmedNotification).not.toHaveBeenCalled()
  })
})
