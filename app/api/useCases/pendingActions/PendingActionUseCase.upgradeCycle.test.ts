import { beforeEach, describe, expect, it, mock } from "bun:test"

const applySubscriptionCycleUpgradeMock = mock(async (_tx: unknown, _params: { masterId: string; cycle: string; nextDueDate: Date }) => {})
const markAppliedMock = mock(async (_tx: unknown, _params: { id: string; paymentId?: string | null }) => {})
const updatePayloadMock = mock(async () => {})
const markFailedMock = mock(async () => {})
const cutOverMock = mock(async (_profileId: string, _provider: string) => {})

mock.module("@/app/api/infra/data/repositories/pendingAction/PendingActionRepository", () => ({
  pendingActionRepository: {
    findApplicableById: mock(async () => null),
    runInTransaction: async (work: (tx: unknown) => Promise<unknown>) => work({}),
    applySubscriptionCycleUpgrade: applySubscriptionCycleUpgradeMock,
    markApplied: markAppliedMock,
    updatePayload: updatePayloadMock,
    markFailed: markFailedMock,
  },
}))
mock.module("@/app/api/useCases/billing/MemberProBillingUseCase", () => ({
  memberProBillingUseCase: { getMemberProContext: mock(async () => ({ isActive: false })) },
}))
mock.module("@/app/api/useCases/providerRenewal/legacyAsaasCutoverComposition", () => ({
  createLegacyAsaasRenewalCutover: () => ({ cutOver: cutOverMock }),
}))

const { PendingActionUseCase } = await import("./PendingActionUseCase")

function makeAction(overrides: Record<string, unknown> = {}) {
  return {
    id: "pa-1",
    masterId: "master-1",
    teamId: null,
    actionType: "upgrade_subscription_cycle",
    status: "pending",
    payload: { targetCycle: "annual", targetMonths: 12, totalCharge: 950 },
    paymentId: null,
    provider: "ABACATE_PAY",
    master: { id: "master-1", email: "master@example.test" },
    ...overrides,
  } as never
}

const apply = (action: never) =>
  (new PendingActionUseCase() as unknown as {
    applyResolvedPendingAction(action: never, paymentId?: string): Promise<{ isValid: boolean; errorMessages: string[] }>
  }).applyResolvedPendingAction(action, "pay-1")

describe("PendingActionUseCase — upgrade de prazo da assinatura (D28)", () => {
  beforeEach(() => {
    for (const fn of [applySubscriptionCycleUpgradeMock, markAppliedMock, updatePayloadMock, markFailedMock, cutOverMock]) fn.mockClear()
  })

  it("grava o prazo novo com vencimento = hoje + meses do prazo, marca a ação aplicada e corta o Asaas legado", async () => {
    const before = Date.now()

    const output = await apply(makeAction())

    expect(output.isValid).toBe(true)
    const params = applySubscriptionCycleUpgradeMock.mock.calls[0]?.[1]
    expect(params).toMatchObject({ masterId: "master-1", cycle: "annual" })
    const expectedYear = new Date(before).getUTCFullYear() + 1
    expect(params?.nextDueDate.getUTCFullYear()).toBeGreaterThanOrEqual(expectedYear)
    expect(markAppliedMock).toHaveBeenCalledTimes(1)
    expect(cutOverMock).toHaveBeenCalledWith("master-1", "ABACATE_PAY")
  })

  it("sem provedor registrado na ação, não tenta o corte do Asaas", async () => {
    await apply(makeAction({ provider: null }))

    expect(applySubscriptionCycleUpgradeMock).toHaveBeenCalledTimes(1)
    expect(cutOverMock).not.toHaveBeenCalled()
  })

  it("falha no corte do Asaas não desfaz o upgrade já aplicado", async () => {
    cutOverMock.mockImplementationOnce(async () => {
      throw new Error("asaas fora")
    })

    const output = await apply(makeAction())

    expect(output.isValid).toBe(true)
    expect(markAppliedMock).toHaveBeenCalledTimes(1)
  })

  it("payload sem prazo válido falha sem alterar a assinatura", async () => {
    for (const payload of [{}, { targetCycle: "weekly", targetMonths: 1 }, { targetCycle: "annual" }]) {
      const output = await apply(makeAction({ payload }))
      expect(output.isValid).toBe(false)
    }
    expect(applySubscriptionCycleUpgradeMock).not.toHaveBeenCalled()
    expect(cutOverMock).not.toHaveBeenCalled()
  })

  it("ação já aplicada é idempotente: não reaplica nem corta de novo", async () => {
    const output = await apply(makeAction({ status: "applied" }))

    expect(output.isValid).toBe(true)
    expect(applySubscriptionCycleUpgradeMock).not.toHaveBeenCalled()
    expect(cutOverMock).not.toHaveBeenCalled()
  })
})
