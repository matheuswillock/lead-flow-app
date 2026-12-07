import { describe, expect, it, mock } from "bun:test"
import type { SelfCheckoutCycleOption } from "@/lib/self-checkout/contracts"
import type {
  CycleUpgradeAccount,
  ISubscriptionCycleUpgradeRepository,
} from "@/app/api/infra/data/repositories/subscriptionCycleUpgrade/ISubscriptionCycleUpgradeRepository"
import {
  CYCLE_UPGRADE_MASTER_ONLY_MESSAGE,
  CYCLE_UPGRADE_UNAVAILABLE_MESSAGE,
  SubscriptionCycleUpgradeUseCase,
} from "./SubscriptionCycleUpgradeUseCase"

const NOW = new Date("2026-12-01T12:00:00.000Z")
const daysFromNow = (days: number) => new Date(NOW.getTime() + days * 86_400_000)

const cycle = (name: SelfCheckoutCycleOption["cycle"], months: number, pixTotal: number): SelfCheckoutCycleOption => ({
  cycle: name,
  label: { monthly: "Mensal", quarterly: "Trimestral", quadrimester: "Quadrimestral", semiannual: "Semestral", annual: "Anual" }[name],
  months,
  pixTotal,
  monthlyEquivalent: pixTotal / months,
})

const CYCLES = [
  cycle("monthly", 1, 100),
  cycle("quarterly", 3, 270),
  cycle("semiannual", 6, 500),
  cycle("annual", 12, 1000),
]

function makeAccount(overrides: Partial<CycleUpgradeAccount> = {}): CycleUpgradeAccount {
  return {
    accountId: "master-1",
    hasPermanentSubscription: false,
    subscriptionStatus: "active",
    extraUsers: [],
    teams: [{ id: "team-a", name: "Time A" }],
    hasManualUnlimitedUsers: false,
    currentCycle: "monthly",
    currentDueDate: daysFromNow(15),
    ...overrides,
  }
}

function makeUseCase(account: CycleUpgradeAccount | null) {
  const repository = {
    findAccount: mock(async () => account),
    cancelOpenUpgrades: mock(async () => {}),
    createUpgradeAction: mock(async () => ({ id: "pa-1" })),
  } satisfies ISubscriptionCycleUpgradeRepository
  const useCase = new SubscriptionCycleUpgradeUseCase({
    repository,
    loadCycleOptions: async () => CYCLES,
    checkoutUrl: (id) => `https://app.test/addon-checkout/${id}`,
    now: () => NOW,
  })
  return { repository, useCase }
}

describe("SubscriptionCycleUpgradeUseCase.getOptions", () => {
  it("o mensal vê trimestral, semestral e anual com o crédito dos 15 dias que sobram", async () => {
    const { useCase } = makeUseCase(makeAccount())

    const output = await useCase.getOptions("sb-1")

    expect(output.isValid).toBe(true)
    const result = output.result as { currentCycle: string; options: Array<{ cycle: string; credit: number; amountDue: number }> }
    expect(result.currentCycle).toBe("monthly")
    expect(result.options.map((option) => option.cycle)).toEqual(["quarterly", "semiannual", "annual"])
    expect(result.options.find((option) => option.cycle === "annual")).toMatchObject({ credit: 50, amountDue: 950 })
  })

  it("o anual não tem upgrade", async () => {
    const { useCase } = makeUseCase(makeAccount({ currentCycle: "annual" }))

    const output = await useCase.getOptions("sb-1")

    expect((output.result as { options: unknown[] }).options).toEqual([])
  })

  it("o semestral nunca vê prazo menor: só o anual", async () => {
    const { useCase } = makeUseCase(makeAccount({ currentCycle: "semiannual" }))

    const output = await useCase.getOptions("sb-1")

    expect((output.result as { options: Array<{ cycle: string }> }).options.map((option) => option.cycle)).toEqual(["annual"])
  })

  it("prazo gravado no vocabulário legado (YEARLY) é tratado como anual", async () => {
    const { useCase } = makeUseCase(makeAccount({ currentCycle: "YEARLY" }))

    expect(((await useCase.getOptions("sb-1")).result as { options: unknown[] }).options).toEqual([])
  })

  it("quem não é master é recusado", async () => {
    const { useCase } = makeUseCase(null)

    const output = await useCase.getOptions("sb-1")

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toBe(CYCLE_UPGRADE_MASTER_ONLY_MESSAGE)
    expect(output.result).toBe("forbidden")
  })

  it("vitalícia, assinatura atrasada ou sem vencimento futuro não têm opções", async () => {
    for (const account of [
      makeAccount({ hasPermanentSubscription: true }),
      makeAccount({ subscriptionStatus: "past_due" }),
      makeAccount({ currentDueDate: daysFromNow(-2) }),
      makeAccount({ currentCycle: null }),
    ]) {
      const { useCase } = makeUseCase(account)
      expect(((await useCase.getOptions("sb-1")).result as { options: unknown[] }).options).toEqual([])
    }
  })
})

describe("SubscriptionCycleUpgradeUseCase.createUpgrade", () => {
  it("cria a ação pendente com o valor recalculado no servidor e devolve o checkout", async () => {
    const { repository, useCase } = makeUseCase(makeAccount())

    const output = await useCase.createUpgrade({ supabaseId: "sb-1", cycle: "annual" })

    expect(output.isValid).toBe(true)
    expect(output.result).toEqual({ pendingActionId: "pa-1", checkoutUrl: "https://app.test/addon-checkout/pa-1", amount: 950 })
    expect(repository.cancelOpenUpgrades).toHaveBeenCalledWith("master-1")
    expect(repository.createUpgradeAction).toHaveBeenCalledWith({
      masterId: "master-1",
      payload: expect.objectContaining({
        targetCycle: "annual",
        targetMonths: 12,
        currentCycle: "monthly",
        currentDueDate: daysFromNow(15).toISOString(),
        totalCharge: 950,
        maxInstallments: 1,
        addonDetail: "Mensal para Anual",
      }),
    })
  })

  it("downgrade, mesmo prazo e prazo desconhecido são recusados sem criar cobrança", async () => {
    const semiannual = makeUseCase(makeAccount({ currentCycle: "semiannual" }))
    for (const target of ["quarterly", "monthly", "semiannual", "weekly"]) {
      const output = await semiannual.useCase.createUpgrade({ supabaseId: "sb-1", cycle: target })
      expect(output.isValid).toBe(false)
      expect(output.errorMessages[0]).toBe(CYCLE_UPGRADE_UNAVAILABLE_MESSAGE)
    }
    expect(semiannual.repository.createUpgradeAction).not.toHaveBeenCalled()
    expect(semiannual.repository.cancelOpenUpgrades).not.toHaveBeenCalled()
  })

  it("gerente (conta que não é master) não cria upgrade", async () => {
    const { repository, useCase } = makeUseCase(null)

    const output = await useCase.createUpgrade({ supabaseId: "sb-gerente", cycle: "annual" })

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toBe(CYCLE_UPGRADE_MASTER_ONLY_MESSAGE)
    expect(repository.createUpgradeAction).not.toHaveBeenCalled()
  })

  it("o prazo vem do servidor: o valor enviado pelo navegador não existe na entrada", async () => {
    const { repository, useCase } = makeUseCase(makeAccount())

    await useCase.createUpgrade({ supabaseId: "sb-1", cycle: "quarterly", amount: 1 } as never)

    expect(repository.createUpgradeAction).toHaveBeenCalledWith({
      masterId: "master-1",
      payload: expect.objectContaining({ totalCharge: 270 - 50 }),
    })
  })
})
