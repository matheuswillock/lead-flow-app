import { afterAll, beforeAll, describe, expect, it, mock, setSystemTime } from "bun:test"

mock.module("server-only", () => ({}))

const { getPlanInfo, resolveBackofficeHasAccess, resolveBackofficeAccessMode } = await import(
  "./BackofficePlatformUsersUseCase"
)

describe("resolveBackofficeHasAccess", () => {
  it("mantém acesso para Member PRO vigente mesmo com assinatura suspensa", () => {
    expect(resolveBackofficeHasAccess({
      hasPermanentSubscription: false,
      subscriptionId: "subscription-1",
      subscriptionStatus: "suspended",
      memberProActive: true,
      isBanned: false,
    })).toBe(true)
  })

  it("banimento prevalece sobre Member PRO", () => {
    expect(resolveBackofficeHasAccess({
      hasPermanentSubscription: false,
      subscriptionId: "subscription-1",
      subscriptionStatus: "active",
      memberProActive: true,
      isBanned: true,
    })).toBe(false)
  })

  it("bloqueia Member PRO expirado mesmo com assinatura local active", () => {
    expect(resolveBackofficeHasAccess({
      hasPermanentSubscription: false,
      subscriptionId: "subscription-1",
      subscriptionStatus: "active",
      memberProActive: false,
      memberProBlocked: true,
      isBanned: false,
    })).toBe(false)
  })
})

describe("resolveBackofficeAccessMode", () => {
  // Relógio fixo depois da janela da virada de 30/11 (D30): estes testes cobrem a regra normal.
  beforeAll(() => setSystemTime(new Date("2027-03-01T12:00:00.000Z")))
  afterAll(() => setSystemTime())

  const DAY_MS = 24 * 60 * 60 * 1000
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS)
  const base = {
    hasPermanentSubscription: false,
    subscriptionId: null as string | null,
    memberProActive: false,
    isBanned: false,
  }

  it("conta ativa → full", () => {
    expect(
      resolveBackofficeAccessMode({
        ...base,
        subscriptionId: "subscription-1",
        subscriptionStatus: "active",
        subscriptionNextDueDate: null,
        profileSubscriptionNextDueDate: null,
      })
    ).toBe("full")
  })

  it("past_due dentro da carência (dia 2) → full, não 'Sem acesso'", () => {
    expect(
      resolveBackofficeAccessMode({
        ...base,
        subscriptionStatus: "past_due",
        subscriptionNextDueDate: daysAgo(2),
        profileSubscriptionNextDueDate: null,
      })
    ).toBe("full")
  })

  it("past_due com carência expirada (dia 10, sem corte superior) → read_only", () => {
    expect(
      resolveBackofficeAccessMode({
        ...base,
        subscriptionStatus: "past_due",
        subscriptionNextDueDate: daysAgo(10),
        profileSubscriptionNextDueDate: null,
      })
    ).toBe("read_only")
    expect(
      resolveBackofficeAccessMode({
        ...base,
        subscriptionStatus: "past_due",
        subscriptionNextDueDate: daysAgo(60),
        profileSubscriptionNextDueDate: null,
      })
    ).toBe("read_only")
  })

  it("suspensa → read_only (sem carência); cancelada e banida → none (decisão de 01/12)", () => {
    const common = {
      ...base,
      subscriptionNextDueDate: daysAgo(2),
      profileSubscriptionNextDueDate: null,
    }

    expect(resolveBackofficeAccessMode({ ...common, subscriptionStatus: "suspended" })).toBe("read_only")
    expect(resolveBackofficeAccessMode({ ...common, subscriptionStatus: "canceled" })).toBe("none")
    expect(resolveBackofficeAccessMode({ ...common, subscriptionStatus: "suspended", isBanned: true })).toBe("none")
  })

  it("past_due sem data de vencimento não é 'sem acesso' (D30): depois da virada fica em leitura; banido/bloqueado → none", () => {
    expect(
      resolveBackofficeAccessMode({
        ...base,
        subscriptionStatus: "past_due",
        subscriptionNextDueDate: null,
        profileSubscriptionNextDueDate: null,
      })
    ).toBe("read_only")
    expect(
      resolveBackofficeAccessMode({
        ...base,
        subscriptionStatus: "past_due",
        subscriptionNextDueDate: daysAgo(10),
        profileSubscriptionNextDueDate: null,
        isBanned: true,
      })
    ).toBe("none")
  })
})

describe("getPlanInfo — T-50.13 (§7.7: coluna Plano correta por construção)", () => {
  it("Member PRO trimestral com valor gravado 91,40 → rótulo real, cobrado 91,40, tabela 274,20 visível", () => {
    const plan = getPlanInfo(false, "manager_base", {
      productName: "Member PRO",
      cycle: "quarterly",
      chargedAmount: 91.4,
      listAmount: 274.2,
    })

    expect(plan.label).toBe("Member PRO — Trimestral")
    expect(plan.amount).toBe(91.4)
    expect(plan.listAmount).toBe(274.2)
    expect(plan.kind).toBe("monthly")
  })

  it("master com assinatura mensal de 79,90 NÃO sai como R$ 59,90 (hardcode morto)", () => {
    const plan = getPlanInfo(false, "manager_base", {
      productName: "CRM",
      cycle: "monthly",
      chargedAmount: 79.9,
      listAmount: 79.9,
    })

    expect(plan.amount).toBe(79.9)
    expect(plan.amount).not.toBe(59.9)
    expect(plan.label).not.toBe("Mensal")
  })
})

describe("getPlanInfo — T-50.14", () => {
  it("sem assinatura nem adesão → Sem plano ativo, amount null", () => {
    const plan = getPlanInfo(false, null, null)

    expect(plan.label).toBe("Sem plano ativo")
    expect(plan.amount).toBeNull()
    expect(plan.listAmount).toBeNull()
    expect(plan.kind).toBe("none")
  })

  it("hasPermanentSubscription → Vitalício (regressão)", () => {
    const plan = getPlanInfo(true, "manager_base", {
      productName: "CRM",
      cycle: "monthly",
      chargedAmount: 79.9,
      listAmount: 79.9,
    })

    expect(plan.label).toBe("Vitalício")
    expect(plan.amount).toBeNull()
    expect(plan.kind).toBe("lifetime")
  })

  it("subscriptionPlan free_trial → Trial (regressão)", () => {
    const plan = getPlanInfo(false, "free_trial", null)

    expect(plan.label).toBe("Trial")
    expect(plan.kind).toBe("trial")
  })

  it("subscriptionPlan=manager_base sem ProfileSubscription (legado sem relação) → rótulo neutro, nunca 'Sem plano ativo' nem preço inventado (achado codex[bot])", () => {
    const plan = getPlanInfo(false, "manager_base", null)

    expect(plan.label).not.toBe("Sem plano ativo")
    expect(plan.label).toBe("Plano legado (sem detalhamento)")
    expect(plan.amount).toBeNull()
    expect(plan.listAmount).toBeNull()
  })

  it("subscriptionPlan=with_operators sem ProfileSubscription → mesmo rótulo neutro", () => {
    const plan = getPlanInfo(false, "with_operators", null)

    expect(plan.label).toBe("Plano legado (sem detalhamento)")
  })
})
