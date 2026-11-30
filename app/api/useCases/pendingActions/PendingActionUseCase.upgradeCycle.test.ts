import { beforeEach, describe, expect, it, mock } from "bun:test"

const DUE = new Date("2026-12-16T12:00:00.000Z")

type SubscriptionState = { subscriptionStatus: string | null; subscriptionCycle: string | null; subscriptionNextDueDate: Date | null } | null
const unchanged = (): SubscriptionState => ({ subscriptionStatus: "active", subscriptionCycle: "MONTHLY", subscriptionNextDueDate: DUE })

const findSubscriptionForUpgradeMock = mock(async (_tx: unknown, _masterId: string): Promise<SubscriptionState> => unchanged())
const applySubscriptionCycleUpgradeMock = mock(async (_tx: unknown, _params: { masterId: string; cycle: string; nextDueDate: Date }) => {})
const markAppliedMock = mock(async (_tx: unknown, _params: { id: string; paymentId?: string | null }) => {})
const updatePayloadMock = mock(async () => {})
const markFailedMock = mock(async () => {})
const cutOverMock = mock(async (_profileId: string, _provider: string) => {})

mock.module("@/app/api/infra/data/repositories/pendingAction/PendingActionRepository", () => ({
  pendingActionRepository: {
    findApplicableById: mock(async () => null),
    runInTransaction: async (work: (tx: unknown) => Promise<unknown>) => work({}),
    findSubscriptionForUpgrade: findSubscriptionForUpgradeMock,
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

const QUOTED_PAYLOAD = {
  currentCycle: "monthly",
  currentDueDate: DUE.toISOString(),
  targetCycle: "annual",
  targetMonths: 12,
  totalCharge: 950,
}

function makeAction(overrides: Record<string, unknown> = {}) {
  return {
    id: "pa-1",
    masterId: "master-1",
    teamId: null,
    actionType: "upgrade_subscription_cycle",
    status: "pending",
    payload: QUOTED_PAYLOAD,
    createdAt: new Date(),
    paymentId: null,
    provider: "ABACATE_PAY",
    master: { id: "master-1", email: "master@example.test" },
    ...overrides,
  } as never
}

const apply = (action: never, options?: Record<string, unknown>) =>
  (new PendingActionUseCase() as unknown as {
    applyResolvedPendingAction(
      action: never,
      paymentId?: string,
      options?: Record<string, unknown>
    ): Promise<{ isValid: boolean; errorMessages: string[] }>
  }).applyResolvedPendingAction(action, "pay-1", options)

const HOURS = 60 * 60 * 1000

describe("PendingActionUseCase — upgrade de prazo da assinatura (D28)", () => {
  beforeEach(() => {
    for (const fn of [applySubscriptionCycleUpgradeMock, markAppliedMock, updatePayloadMock, markFailedMock, cutOverMock]) fn.mockClear()
    findSubscriptionForUpgradeMock.mockImplementation(async () => unchanged())
  })

  it("grava o prazo novo com vencimento = hoje + meses do prazo, marca a ação aplicada e corta o Asaas legado", async () => {
    const before = Date.now()

    const output = await apply(makeAction())

    expect(output.isValid).toBe(true)
    const params = applySubscriptionCycleUpgradeMock.mock.calls[0]?.[1]
    expect(params).toMatchObject({ masterId: "master-1", cycle: "annual" })
    expect(params?.nextDueDate.getUTCFullYear()).toBeGreaterThanOrEqual(new Date(before).getUTCFullYear() + 1)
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
    for (const payload of [{}, { ...QUOTED_PAYLOAD, targetCycle: "weekly" }, { ...QUOTED_PAYLOAD, targetMonths: undefined }]) {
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

  describe("a assinatura mudou entre a criação do upgrade e o pagamento (achado da revisão de segurança)", () => {
    const expectRefused = async (state: SubscriptionState) => {
      findSubscriptionForUpgradeMock.mockImplementation(async () => state)

      const output = await apply(makeAction())

      expect(output.isValid).toBe(false)
      expect(output.errorMessages[0]).toContain("revisão manual")
      expect(applySubscriptionCycleUpgradeMock).not.toHaveBeenCalled()
      expect(markAppliedMock).not.toHaveBeenCalled()
      expect(cutOverMock).not.toHaveBeenCalled()
    }

    it("o prazo atual já é outro (subiu por outro caminho): não rebaixa nem reaplica", async () => {
      await expectRefused({ ...unchanged()!, subscriptionCycle: "SEMIANNUALLY" })
    })

    it("o prazo atual já é o alvo ou maior: nunca vira downgrade", async () => {
      await expectRefused({ ...unchanged()!, subscriptionCycle: "YEARLY" })
    })

    it("o vencimento mudou (renovou ou foi ajustado): o crédito pago não vale mais", async () => {
      await expectRefused({ ...unchanged()!, subscriptionNextDueDate: new Date("2027-01-16T12:00:00.000Z") })
    })

    it("a assinatura deixou de estar ativa (atrasou ou cancelou)", async () => {
      await expectRefused({ ...unchanged()!, subscriptionStatus: "past_due" })
      await expectRefused({ ...unchanged()!, subscriptionStatus: "canceled" })
    })

    it("o perfil do master não existe mais", async () => {
      await expectRefused(null)
    })

    it("cotação com mais de 24 h: o crédito está velho, o pagamento vai para revisão manual", async () => {
      const output = await apply(makeAction({ createdAt: new Date(Date.now() - 25 * HOURS) }))

      expect(output.isValid).toBe(false)
      expect(output.errorMessages[0]).toContain("cotação do upgrade venceu")
      expect(applySubscriptionCycleUpgradeMock).not.toHaveBeenCalled()
      expect(markAppliedMock).not.toHaveBeenCalled()
    })

    it("dentro das 24 h a cotação ainda vale", async () => {
      const output = await apply(makeAction({ createdAt: new Date(Date.now() - 23 * HOURS) }))

      expect(output.isValid).toBe(true)
      expect(applySubscriptionCycleUpgradeMock).toHaveBeenCalledTimes(1)
    })

    it("baixa externa do backoffice é decisão do operador: aplica mesmo com a cotação velha", async () => {
      const old = makeAction({ createdAt: new Date(Date.now() - 72 * HOURS) })

      const output = await apply(old, {
        externalPayment: { reference: "PIX-1", proofUrl: null, operatorId: "op-1", paidAt: new Date().toISOString() },
      })

      expect(output.isValid).toBe(true)
      expect(applySubscriptionCycleUpgradeMock).toHaveBeenCalledTimes(1)
    })

    it("payload antigo, sem o vencimento da criação, não é aplicado", async () => {
      const output = await apply(makeAction({ payload: { ...QUOTED_PAYLOAD, currentDueDate: undefined } }))

      expect(output.isValid).toBe(false)
      expect(applySubscriptionCycleUpgradeMock).not.toHaveBeenCalled()
    })
  })
})
