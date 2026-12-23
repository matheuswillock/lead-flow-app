import { describe, expect, it, mock } from "bun:test"

process.env.NEXT_PUBLIC_APP_URL ??= "http://localhost:3000"

const createAddMemberPendingAction = mock(async () => ({
  pendingActionId: "pa-1",
  checkoutUrl: "https://example.com/checkout",
  totalCharge: 19.9,
  remainingMonths: 1,
}))

const fakeEmailService = {
  sendEmailWithProfileTracking: async () => undefined,
  sendEmail: async () => undefined,
}

mock.module("server-only", () => ({}))
mock.module("@/lib/services/EmailService", () => ({
  EmailService: class {},
  emailService: fakeEmailService,
  createEmailService: () => fakeEmailService,
  getEmailService: () => fakeEmailService,
}))
mock.module("@/app/api/useCases/audit/AuditLogWriter", () => ({
  auditLogWriter: {
    logAudit: async () => undefined,
  },
}))
mock.module("@/app/api/useCases/billing/MemberProBillingUseCase", () => ({
  memberProBillingUseCase: {
    shouldBypassIncrementalCharge: async () => false,
    syncBillingAfterUsageChange: async () => undefined,
  },
}))
mock.module("@/app/api/services/billing/IncrementalBillingService", () => ({
  incrementalBillingService: {
    projectBilling: async () => ({ billingDelta: 19.9 }),
  },
}))
mock.module("./BackofficeIncrementalBillingCoordinator", () => ({
  backofficeIncrementalBillingCoordinator: {
    assertChargeableMaster: () => null,
    createAddMemberPendingAction,
  },
}))

const { BackofficePlatformUsersUseCase } = await import("./BackofficePlatformUsersUseCase")
type Repo = ConstructorParameters<typeof BackofficePlatformUsersUseCase>[0]

function makeRepository(overrides?: { existingPermanent?: boolean }) {
  const addExistingProfileToTeam = mock(async () => ({ teamMemberId: "tm-1" }))
  const assertUserSubscriptionCapacity = mock(async () => undefined)
  const repo = {
    findMasterUserBillingById: async () => ({
      id: "master-1",
      email: "master@example.com",
      fullName: "Master",
      asaasCustomerId: "cus_1",
      asaasSubscriptionId: "sub_1",
      subscriptionId: "sub-id-1",
      subscriptionStatus: "past_due",
      subscriptionPlan: "crm",
      hasPermanentSubscription: false,
      hasUnlimitedUsers: false,
      cpfCnpj: "12345678909",
    }),
    findTeamByIdAndMasterId: async () => ({ id: "team-1", name: "Time 1" }),
    findProfileByEmail: async () => ({
      id: "support-1",
      email: "dudagora@gmail.com",
      fullName: "Maria Eduarda",
      supabaseId: "supa-1",
      isMaster: false,
      managerId: "bruno-1",
      hasPermanentSubscription: overrides?.existingPermanent ?? true,
    }),
    findTeamMember: async () => null,
    profileBelongsToMasterAccount: async () => false,
    assertUserSubscriptionCapacity,
    addExistingProfileToTeam,
  } as unknown as Repo

  return { repo, addExistingProfileToTeam, assertUserSubscriptionCapacity }
}

describe("BackofficePlatformUsersUseCase.addMemberToMasterUser", () => {
  it("não gera cobrança para usuário de suporte/permanente mesmo com generateCharge=true", async () => {
    createAddMemberPendingAction.mockClear()
    const { repo, addExistingProfileToTeam, assertUserSubscriptionCapacity } = makeRepository({
      existingPermanent: true,
    })
    const useCase = new BackofficePlatformUsersUseCase(repo)

    const output = await useCase.addMemberToMasterUser("master-1", {
      fullName: "Maria Eduarda",
      email: "dudagora@gmail.com",
      role: "manager",
      functions: [],
      teamId: "team-1",
      generateCharge: true,
    })

    expect(output.isValid).toBe(true)
    expect(output.result).toEqual({ profileId: "support-1" })
    expect(addExistingProfileToTeam).toHaveBeenCalledTimes(1)
    expect(assertUserSubscriptionCapacity).not.toHaveBeenCalled()
    expect(createAddMemberPendingAction).not.toHaveBeenCalled()
  })

  it("não gera cobrança para usuário existente quando generateCharge=false", async () => {
    createAddMemberPendingAction.mockClear()
    const { repo, addExistingProfileToTeam, assertUserSubscriptionCapacity } = makeRepository({
      existingPermanent: false,
    })
    const useCase = new BackofficePlatformUsersUseCase(repo)

    const output = await useCase.addMemberToMasterUser("master-1", {
      fullName: "Outro Usuário",
      email: "outro@example.com",
      role: "operator",
      functions: [],
      teamId: "team-1",
      generateCharge: false,
    })

    expect(output.isValid).toBe(true)
    expect(output.result).toEqual({ profileId: "support-1" })
    expect(addExistingProfileToTeam).toHaveBeenCalledTimes(1)
    expect(assertUserSubscriptionCapacity).not.toHaveBeenCalled()
    expect(createAddMemberPendingAction).not.toHaveBeenCalled()
  })
})
