import { beforeEach, describe, expect, it, mock } from "bun:test"
import { prismaModuleMock, registerPrismaModuleMock } from "@/test/support/prisma-module-mock"

registerPrismaModuleMock()

const profileFindUnique = mock(async () => null as Record<string, unknown> | null)
const teamMemberFindMany = mock(async () => [] as Record<string, unknown>[])
const profileUpdate = mock(async () => ({}))
const profileSubscriptionUpdateMany = mock(async () => ({ count: 1 }))
const profileSubscriptionFindUnique = mock(async () => null as Record<string, unknown> | null)
const profileSubscriptionCreate = mock(async () => ({}))
const changeLogCreate = mock(async () => ({}))
const billingGracePaymentFindFirst = mock(async () => null as Record<string, unknown> | null)
const billingGracePaymentUpdate = mock(async () => ({ id: "pay-1", status: "completed" }))

prismaModuleMock.profile = {
  findUnique: profileFindUnique,
  update: profileUpdate,
}
prismaModuleMock.teamMember = {
  findMany: teamMemberFindMany,
}
prismaModuleMock.profileSubscription = {
  updateMany: profileSubscriptionUpdateMany,
}
prismaModuleMock.billingGracePayment = {
  findFirst: billingGracePaymentFindFirst,
  update: billingGracePaymentUpdate,
}
prismaModuleMock.$transaction = mock(async (callback: (tx: unknown) => Promise<unknown>) =>
  callback({
    $queryRaw: mock(async () => []),
    billingGracePayment: {
      findFirst: billingGracePaymentFindFirst,
      update: billingGracePaymentUpdate,
    },
    profile: {
      findUnique: profileFindUnique,
      update: profileUpdate,
    },
    profileSubscription: {
      updateMany: profileSubscriptionUpdateMany,
      findUnique: profileSubscriptionFindUnique,
      create: profileSubscriptionCreate,
    },
    subscriptionChangeLog: { create: changeLogCreate },
    team: { findMany: mock(async () => []) },
    teamMember: { deleteMany: mock(async () => ({ count: 0 })) },
  })
)

const { BillingGracePaymentRepository } = await import("./BillingGracePaymentRepository")

function makeMasterProfile(overrides: Record<string, unknown> = {}) {
  return {
    id: "master-1",
    activeTeamId: "team-1",
    fullName: "Master Corretor",
    email: "master@corretora.com.br",
    cpfCnpj: "12345678909",
    phone: "11999999999",
    isMaster: true,
    subscriptionId: "sub-1",
    hasUnlimitedUsers: false,
    hasPermanentSubscription: false,
    hasMonthlyPixOffer: false,
    subscriptionCycle: "monthly",
    subscriptionNextDueDate: new Date("2026-11-01T03:00:00.000Z"),
    subscription: null,
    userTypeAssignment: null,
    teamsOwned: [{ id: "team-1", name: "Time Principal" }],
    ...overrides,
  }
}

describe("BillingGracePaymentRepository.findAccountContext", () => {
  beforeEach(() => {
    profileFindUnique.mockClear()
    teamMemberFindMany.mockClear()
    profileUpdate.mockClear()
    profileSubscriptionUpdateMany.mockClear()
    billingGracePaymentFindFirst.mockClear()
    billingGracePaymentUpdate.mockClear()
  })

  it("exclui usuários de suporte (backoffice/corretorstudio e e-mails de suporte) e mantém outros membros", async () => {
    profileFindUnique.mockResolvedValueOnce(makeMasterProfile())
    teamMemberFindMany.mockResolvedValueOnce([
      {
        role: "manager",
        createdAt: new Date("2026-01-01"),
        profile: { id: "u-bo-1", fullName: "Joao", email: "joao@corretorstudio.com.br", backofficeUser: { id: "bo-1" } },
      },
      {
        role: "manager",
        createdAt: new Date("2026-01-02"),
        profile: { id: "u-bo-2", fullName: "Bruna Geovana", email: "brunageovana@corretorstudio.com.br", backofficeUser: { id: "bo-2" } },
      },
      {
        role: "operator",
        createdAt: new Date("2026-01-03"),
        profile: { id: "u-sup-1", fullName: "Matheus", email: "matheuswillock@gmail.com", backofficeUser: null },
      },
      {
        role: "manager",
        createdAt: new Date("2026-01-04"),
        profile: { id: "u-sup-2", fullName: "Bruno", email: "bruno@onsidemarketing.com.br", backofficeUser: null },
      },
      {
        role: "operator",
        createdAt: new Date("2026-01-05"),
        profile: { id: "u-sup-3", fullName: "Debora", email: "dtaytson@gmail.com", backofficeUser: null },
      },
      {
        role: "operator",
        createdAt: new Date("2026-01-06"),
        profile: { id: "u-sup-4", fullName: "Bruna", email: "bgeovanaa234@gmail.com", backofficeUser: null },
      },
      {
        role: "operator",
        createdAt: new Date("2026-01-07"),
        profile: { id: "u-sup-5", fullName: "Thuane", email: "thuane@onsidemarketing.com.br", backofficeUser: null },
      },
      {
        role: "operator",
        createdAt: new Date("2026-01-08"),
        profile: { id: "u-sup-6", fullName: "Marketing", email: "marketing@onsidemarketing.com.br", backofficeUser: null },
      },
      {
        role: "operator",
        createdAt: new Date("2026-01-09"),
        profile: { id: "u-sup-7", fullName: "Eduarda", email: "dudagora@gmail.com", backofficeUser: null },
      },
      {
        role: "operator",
        createdAt: new Date("2026-01-10"),
        profile: { id: "u-op-1", fullName: "Ana Operadora", email: "ana@corretora.com.br", backofficeUser: null },
      },
      {
        role: "backoffice",
        createdAt: new Date("2026-01-11"),
        profile: { id: "u-adm-1", fullName: "Clara Admin", email: "clara@corretora.com.br", backofficeUser: null },
      },
      {
        role: "manager",
        createdAt: new Date("2026-01-12"),
        profile: { id: "u-op-1", fullName: "Ana Operadora", email: "ana@corretora.com.br", backofficeUser: null },
      },
    ])

    const ctx = await new BillingGracePaymentRepository().findAccountContext("sb-1")

    expect(ctx?.extraUsers).toEqual([
      { id: "u-op-1", name: "Ana Operadora", email: "ana@corretora.com.br", role: "operator" },
      { id: "u-adm-1", name: "Clara Admin", email: "clara@corretora.com.br", role: "backoffice" },
    ])
  })

  it("conta anual expirada não é tratada como ilimitado manual para ciclos menores", async () => {
    profileFindUnique.mockResolvedValueOnce(
      makeMasterProfile({
        hasUnlimitedUsers: true,
        subscriptionCycle: "annual",
      })
    )
    teamMemberFindMany.mockResolvedValueOnce([
      {
        role: "operator",
        createdAt: new Date("2026-01-10"),
        profile: { id: "u-op-1", fullName: "Ana", email: "ana@corretora.com.br", backofficeUser: null },
      },
    ])

    const ctx = await new BillingGracePaymentRepository().findAccountContext("sb-1")

    expect(ctx?.hasManualUnlimitedUsers).toBe(false)
    expect(ctx?.currentCycle).toBe("annual")
  })

  it("conta mensal com ilimitado concedido manualmente mantém hasManualUnlimitedUsers = true", async () => {
    profileFindUnique.mockResolvedValueOnce(
      makeMasterProfile({
        hasUnlimitedUsers: true,
        subscriptionCycle: "monthly",
      })
    )
    teamMemberFindMany.mockResolvedValueOnce([])

    const ctx = await new BillingGracePaymentRepository().findAccountContext("sb-1")

    expect(ctx?.hasManualUnlimitedUsers).toBe(true)
  })
})

describe("BillingGracePaymentRepository.completeAndRestoreAccess", () => {
  beforeEach(() => {
    profileFindUnique.mockClear()
    profileUpdate.mockClear()
    profileSubscriptionUpdateMany.mockClear()
    billingGracePaymentFindFirst.mockClear()
    billingGracePaymentUpdate.mockClear()
  })

  it("ao renovar de anual para mensal, limpa hasUnlimitedUsers no perfil", async () => {
    billingGracePaymentFindFirst.mockResolvedValueOnce({
      id: "pay-1",
      accountId: "master-1",
      status: "confirmed",
      cycle: "monthly",
      revokedProfileIds: [],
      revokedTeamIds: [],
      addedTeamNames: [],
      addedUsers: [],
    })
    profileFindUnique.mockResolvedValueOnce({
      subscriptionNextDueDate: new Date("2026-11-01T03:00:00.000Z"),
      subscriptionCycle: "annual",
      hasUnlimitedUsers: true,
      functions: [],
      activeTeamId: "team-1",
      subscription: null,
      userTypeAssignment: null,
    })

    await new BillingGracePaymentRepository().completeAndRestoreAccess("pay-1", { actorProfileId: null, source: "webhook" }, new Date("2026-11-02T12:00:00.000Z"))

    expect(profileUpdate).toHaveBeenCalledWith({
      where: { id: "master-1" },
      data: expect.objectContaining({
        subscriptionStatus: "active",
        subscriptionCycle: "monthly",
        hasUnlimitedUsers: false,
      }),
    })
  })

  it("ao renovar para anual, marca hasUnlimitedUsers = true no perfil", async () => {
    billingGracePaymentFindFirst.mockResolvedValueOnce({
      id: "pay-2",
      accountId: "master-1",
      status: "confirmed",
      cycle: "annual",
      revokedProfileIds: [],
      revokedTeamIds: [],
      addedTeamNames: [],
      addedUsers: [],
    })
    profileFindUnique.mockResolvedValueOnce({
      subscriptionNextDueDate: new Date("2026-11-01T03:00:00.000Z"),
      subscriptionCycle: "monthly",
      hasUnlimitedUsers: false,
      functions: [],
      activeTeamId: "team-1",
      subscription: null,
      userTypeAssignment: null,
    })

    await new BillingGracePaymentRepository().completeAndRestoreAccess("pay-2", { actorProfileId: null, source: "webhook" }, new Date("2026-11-02T12:00:00.000Z"))

    expect(profileUpdate).toHaveBeenCalledWith({
      where: { id: "master-1" },
      data: expect.objectContaining({
        subscriptionStatus: "active",
        subscriptionCycle: "annual",
        hasUnlimitedUsers: true,
      }),
    })
  })

  describe("pagamento por qualquer provedor", () => {
    const confirmedPayment = {
      id: "pay-3",
      accountId: "master-1",
      status: "confirmed",
      cycle: "monthly",
      amountCents: 14970,
      provider: "OUTRO_PSP",
      revokedProfileIds: [],
      revokedTeamIds: [],
      addedTeamNames: [],
      addedUsers: [],
    }
    const overdueAccount = {
      subscriptionStatus: "past_due",
      subscriptionNextDueDate: new Date("2026-12-13T00:00:00.000Z"),
      subscriptionCycle: "monthly",
      hasUnlimitedUsers: false,
      functions: [],
      activeTeamId: "team-1",
      subscription: { subscriptionStatus: "past_due", subscriptionCycle: "monthly", subscriptionNextDueDate: null, provider: null },
      userTypeAssignment: null,
    }
    const complete = () =>
      new BillingGracePaymentRepository().completeAndRestoreAccess(
        "pay-3",
        { actorProfileId: null, source: "webhook" },
        new Date("2026-12-16T14:50:04.000Z"),
      )

    beforeEach(() => {
      changeLogCreate.mockClear()
      profileSubscriptionCreate.mockClear()
      billingGracePaymentFindFirst.mockResolvedValueOnce(confirmedPayment)
      profileFindUnique.mockResolvedValueOnce(overdueAccount)
    })

    it("grava na assinatura o provedor que recebeu e o vencimento do ciclo pago", async () => {
      await complete()

      expect(profileSubscriptionUpdateMany).toHaveBeenCalledWith({
        where: { profileId: "master-1" },
        data: {
          subscriptionStatus: "active",
          subscriptionNextDueDate: new Date("2027-01-13T00:00:00.000Z"),
          subscriptionCycle: "monthly",
          provider: "OUTRO_PSP",
        },
      })
      expect(profileSubscriptionCreate).not.toHaveBeenCalled()
    })

    it("atraso maior que o ciclo: conta da data do pagamento, mesmo com o evento processado depois", async () => {
      billingGracePaymentFindFirst.mockReset()
      profileFindUnique.mockReset()
      billingGracePaymentFindFirst.mockResolvedValueOnce({ ...confirmedPayment, confirmedAt: new Date("2026-12-14T10:00:00.000Z") })
      profileFindUnique.mockResolvedValueOnce({ ...overdueAccount, subscriptionNextDueDate: new Date("2026-09-13T00:00:00.000Z") })

      await complete()

      expect(profileSubscriptionUpdateMany).toHaveBeenLastCalledWith({
        where: { profileId: "master-1" },
        data: expect.objectContaining({
          subscriptionStatus: "active",
          subscriptionNextDueDate: new Date("2027-01-14T10:00:00.000Z"),
        }),
      })
    })

    it("registra no histórico o que foi resolvido, com antes e depois", async () => {
      await complete()

      expect(changeLogCreate).toHaveBeenCalledTimes(1)
      expect(changeLogCreate).toHaveBeenCalledWith({
        data: {
          profileId: "master-1",
          source: "billing_renewal_payment",
          actorProfileId: null,
          changeType: "renewal_payment_applied",
          eventType: "renewed",
          before: {
            profileStatus: "past_due",
            profileSubscriptionStatus: "past_due",
            subscriptionNextDueDate: "2026-12-13T00:00:00.000Z",
            subscriptionCycle: "monthly",
            provider: null,
          },
          after: {
            profileStatus: "active",
            profileSubscriptionStatus: "active",
            subscriptionNextDueDate: "2027-01-13T00:00:00.000Z",
            subscriptionCycle: "monthly",
            provider: "OUTRO_PSP",
          },
          metadata: {
            resolution: "Pagamento da renovação aplicado: assinatura ativa até 2027-01-13 (ciclo monthly).",
            paymentId: "pay-3",
            amountCents: 14970,
          },
        },
      })
    })

    it("conta sem linha de assinatura ganha uma com o provedor que recebeu", async () => {
      profileSubscriptionUpdateMany.mockResolvedValueOnce({ count: 0 })
      profileFindUnique.mockResolvedValueOnce({ subscriptionStatus: "active", subscriptionCycle: "monthly" })

      await complete()

      expect(profileSubscriptionCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ profileId: "master-1", provider: "OUTRO_PSP", subscriptionStatus: "active" }),
      })
    })
  })
})
