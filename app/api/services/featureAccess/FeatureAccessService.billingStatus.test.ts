import { afterAll, beforeAll, beforeEach, describe, expect, it, mock, setSystemTime } from "bun:test"
import type { SubscriptionStatus } from "@prisma/client"
import type {
  ActiveFeatureRecord,
  ActiveUserSubscriptionRecord,
  BetaEligibilityContext,
  IFeatureAccessRepository,
  OwnerUserTypeAssignment,
  UserRoleInfo,
} from "@/app/api/infra/data/repositories/featureAccess/IFeatureAccessRepository"

mock.module("@/lib/account/isAccountMasterBanned", () => ({
  isAccountMasterBanned: mock(async () => false),
}))

const { FeatureAccessService } = await import("./FeatureAccessService")

const PROFILE_ID = "profile-1"
const MANAGER_ID = "profile-1"
const TEAM_ID = "team-1"

function makeFeature(overrides: Partial<ActiveFeatureRecord> = {}): ActiveFeatureRecord {
  return {
    id: overrides.slug ? `feature-${overrides.slug}` : "feature-crm",
    slug: "crm",
    name: "CRM",
    parentId: null,
    inheritParentSettings: false,
    betaEnabled: false,
    chargeDuringBeta: false,
    accessMode: "PUBLIC",
    defaultAccessLevel: "FULL",
    billedSeparately: false,
    productSlug: null,
    accessRules: [],
    ...overrides,
  } as ActiveFeatureRecord
}

function makeUserRole(overrides: Partial<UserRoleInfo> = {}): UserRoleInfo {
  return {
    isMaster: true,
    role: "manager",
    functions: [],
    canManageAccountTeams: true,
    canCreateAccountUsers: true,
    userTypeSlug: "common",
    memberProActive: false,
    memberProExpiresAt: null,
    activeTeamId: TEAM_ID,
    ...overrides,
  }
}


class FakeFeatureAccessRepository implements IFeatureAccessRepository {
  features: ActiveFeatureRecord[] = []
  userSubscriptions: ActiveUserSubscriptionRecord[] = []
  ownerSubscriptions: ActiveUserSubscriptionRecord[] = []
  temporaryBillingGrace = false
  expiredMemberProCrmGrace = false
  betaEligibleFeatureIds = new Set<string>()
  currentUserRole = makeUserRole()
  ownerSubscriptionStatus: SubscriptionStatus | null = "past_due"
  ownerSubscriptionNextDueDate: Date | null = null
  ownerProfileNextDueDate: Date | null = null
  ownerHasPermanentSubscription = false
  ownerProductFeatureSlugs: string[] | null = null
  ownerUserTypeAssignment: { slug: string; accessStartsAt: string | null; accessExpiresAt: string | null } | null = null

  async listActiveFeatures() {
    return this.features
  }

  async findTeamMasterId() {
    return MANAGER_ID
  }

  async findOwnerProfile() {
    return {
      hasPermanentSubscription: false,
      subscriptionStatus: this.ownerSubscriptionStatus,
      subscriptionNextDueDate: this.ownerProfileNextDueDate,
    }
  }

  async findOwnerProfileSubscription() {
    return {
      hasPermanentSubscription: this.ownerHasPermanentSubscription,
      subscriptionStatus: this.ownerSubscriptionStatus,
      subscriptionNextDueDate: this.ownerSubscriptionNextDueDate,
      product: this.ownerProductFeatureSlugs ? { featureSlugs: this.ownerProductFeatureSlugs } : null,
    }
  }

  async listActiveUserSubscriptions(profileId: string) {
    if (profileId === MANAGER_ID) return this.ownerSubscriptions
    return this.userSubscriptions
  }

  async hasActiveTemporaryBillingGrace() {
    return this.temporaryBillingGrace
  }

  async hasActiveExpiredMemberProCrmGrace() {
    return this.expiredMemberProCrmGrace
  }

  async listActiveBetaGrantsForProfile() {
    return []
  }

  async resolveBetaEligibleFeatureIds(_ctx: BetaEligibilityContext) {
    return this.betaEligibleFeatureIds
  }

  async findCurrentUserRoleInfo() {
    return this.currentUserRole
  }

  async findUserTypeAssignment(): Promise<OwnerUserTypeAssignment | null> {
    return this.ownerUserTypeAssignment
  }
}

describe("FeatureAccessService.resolveAllowedSlugs — bloqueio imediato por status de cobrança", () => {
  let repository: FakeFeatureAccessRepository
  let service: InstanceType<typeof FeatureAccessService>

  // Relógio fixo depois da janela da virada de 30/11: estes testes cobrem a regra normal.
  beforeAll(() => setSystemTime(new Date("2027-03-01T12:00:00.000Z")))
  afterAll(() => setSystemTime())

  beforeEach(() => {
    repository = new FakeFeatureAccessRepository()
    repository.features = [
      makeFeature({ id: "feature-crm", slug: "crm", productSlug: null }),
      makeFeature({ id: "feature-crm-automations", slug: "crm-automations", productSlug: null }),
      makeFeature({ id: "feature-email", slug: "email", productSlug: "email" }),
      makeFeature({ id: "feature-whatsapp", slug: "whatsapp", productSlug: "whatsapp" }),
    ]
    service = new FeatureAccessService(repository)
  })

  it("past_due sem data de vencimento não é pausada: fica em somente leitura, sem add-ons que não contratou", async () => {
    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.mode).toBe("read_only")
  })

  it("libera somente funcionalidades do produto contratado durante a concessão temporária", async () => {
    repository.temporaryBillingGrace = true
    repository.ownerProductFeatureSlugs = ["crm"]

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toContain("crm")
    expect(access.slugs).not.toContain("email")
    expect(access.slugs).not.toContain("whatsapp")
  })

  it("libera Email em beta gratuito durante a carência para manager", async () => {
    repository.features = [
      makeFeature({
        id: "feature-email",
        slug: "email",
        accessMode: "ADDON",
        productSlug: "email",
        betaEnabled: true,
        chargeDuringBeta: false,
        accessRules: [
          { principal: "MASTER", accessLevel: "FULL" },
          { principal: "MANAGER", accessLevel: "FULL" },
          { principal: "BACKOFFICE", accessLevel: "FULL" },
          { principal: "OPERATOR", accessLevel: "FULL" },
          { principal: "SDR", accessLevel: "FULL" },
          { principal: "CLOSER", accessLevel: "FULL" },
        ],
      }),
    ]
    repository.temporaryBillingGrace = true
    repository.betaEligibleFeatureIds = new Set(["feature-email"])
    repository.currentUserRole = makeUserRole({
      isMaster: false,
      role: "manager",
      functions: ["SDR", "CLOSER"],
    })

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toContain("email")
    expect(access.betaLabelSlugs).toContain("email")
  })

  it("mantém Email restrito a manager/master durante a carência mesmo com regras amplas", async () => {
    repository.features = [
      makeFeature({
        id: "feature-email",
        slug: "email",
        accessMode: "ADDON",
        productSlug: "email",
        betaEnabled: true,
        chargeDuringBeta: false,
        accessRules: [
          { principal: "MASTER", accessLevel: "FULL" },
          { principal: "MANAGER", accessLevel: "FULL" },
          { principal: "SDR", accessLevel: "FULL" },
          { principal: "CLOSER", accessLevel: "FULL" },
        ],
      }),
    ]
    repository.temporaryBillingGrace = true
    repository.betaEligibleFeatureIds = new Set(["feature-email"])
    repository.currentUserRole = makeUserRole({
      isMaster: false,
      role: "operator",
      functions: ["SDR"],
      canManageAccountTeams: false,
      canCreateAccountUsers: false,
    })

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).not.toContain("email")
    expect(access.betaSlugs).toContain("email")
  })

  it("não libera beta cobrado durante a carência sem o produto contratado", async () => {
    repository.features = [
      makeFeature({
        id: "feature-email",
        slug: "email",
        accessMode: "ADDON",
        productSlug: "email",
        betaEnabled: true,
        chargeDuringBeta: true,
        accessRules: [{ principal: "MANAGER", accessLevel: "FULL" }],
      }),
    ]
    repository.temporaryBillingGrace = true
    repository.betaEligibleFeatureIds = new Set(["feature-email"])

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).not.toContain("email")
    expect(access.betaSlugs).toContain("email")
  })

  it("sem concessão e com a carência encerrada: somente leitura, nunca acesso pausado", async () => {
    repository.ownerSubscriptions = [{ product: { featureSlugs: ["crm"] } }]

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.mode).toBe("read_only")
  })

  it("suspended vai direto para somente leitura, sem carência e sem acesso pausado (decisão de 01/12)", async () => {
    repository.ownerSubscriptionStatus = "suspended"

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.mode).toBe("read_only")
    expect(access.slugs).toContain("crm")
  })

  it("bloqueia canceled imediatamente", async () => {
    repository.ownerSubscriptionStatus = "canceled"

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toEqual([])
  })

  it("mantém assinatura permanente liberada mesmo com status past_due", async () => {
    repository.ownerHasPermanentSubscription = true

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toContain("crm")
    expect(access.slugs).toContain("email")
    expect(access.slugs).toContain("whatsapp")
  })

  it("mantém active liberada mesmo com vencimento antigo", async () => {
    repository.ownerSubscriptionStatus = "active"
    repository.ownerSubscriptionNextDueDate = new Date("2020-01-01")

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toContain("crm")
    expect(access.slugs).toContain("email")
    expect(access.slugs).toContain("whatsapp")
  })

  it("não restringe acesso normal quando a concessão antiga ainda está marcada como ativa", async () => {
    repository.ownerSubscriptionStatus = "active"
    repository.temporaryBillingGrace = true

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toContain("crm")
    expect(access.slugs).toContain("email")
    expect(access.slugs).toContain("whatsapp")
  })

  it("libera Member PRO vigente mesmo com assinatura suspensa", async () => {
    repository.ownerUserTypeAssignment = {
      slug: "member_pro",
      accessStartsAt: new Date(Date.now() - 1_000).toISOString(),
      accessExpiresAt: new Date(Date.now() + 100 * 24 * 60 * 60 * 1_000).toISOString(),
    }
    repository.ownerSubscriptionStatus = "suspended"

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toContain("crm")
  })

  it("Member PRO vigente com assinatura past_due e sem carência mantém os itens CRM pagos (caso YOU POP)", async () => {
    // Fixture fiel ao banco: crm e filhos são PAID com productSlug "crm".
    repository.features = [
      makeFeature({ id: "feature-crm", slug: "crm", accessMode: "PAID", productSlug: "crm" }),
      makeFeature({
        id: "feature-crm-dashboard",
        slug: "crm-dashboard",
        accessMode: "PAID",
        productSlug: "crm",
        parentId: "feature-crm",
        inheritParentSettings: true,
      }),
      makeFeature({ id: "feature-public-forms", slug: "public-forms", accessMode: "PUBLIC" }),
    ]
    repository.ownerUserTypeAssignment = {
      slug: "member_pro",
      accessStartsAt: new Date(Date.now() - 1_000).toISOString(),
      accessExpiresAt: new Date(Date.now() + 100 * 24 * 60 * 60 * 1_000).toISOString(),
    }
    repository.ownerSubscriptionStatus = "past_due"
    repository.ownerProductFeatureSlugs = ["crm"]
    // listActiveUserSubscriptions vazio: o plano CRM venceu (endDate no passado).

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toContain("crm")
    expect(access.slugs).toContain("crm-dashboard")
  })

  it("Member PRO vigente libera o CRM mesmo sem plano na assinatura e com o plano CRM vencido (caso RCACC)", async () => {
    repository.features = [
      makeFeature({ id: "feature-crm", slug: "crm", accessMode: "PAID", productSlug: "crm" }),
      makeFeature({
        id: "feature-crm-dashboard",
        slug: "crm-dashboard",
        accessMode: "PAID",
        productSlug: "crm",
        parentId: "feature-crm",
        inheritParentSettings: true,
      }),
      makeFeature({ id: "feature-email", slug: "email", accessMode: "ADDON", productSlug: "email" }),
    ]
    repository.ownerUserTypeAssignment = {
      slug: "member_pro",
      accessStartsAt: new Date(Date.now() - 1_000).toISOString(),
      accessExpiresAt: new Date(Date.now() + 100 * 24 * 60 * 60 * 1_000).toISOString(),
    }
    repository.ownerSubscriptionStatus = "active"
    repository.ownerProductFeatureSlugs = null // profile subscription sem produto
    // listActiveUserSubscriptions vazio: o plano CRM venceu (endDate no passado).

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toContain("crm")
    expect(access.slugs).toContain("crm-dashboard")
    // Member PRO libera só o CRM, não add-ons de outros produtos.
    expect(access.slugs).not.toContain("email")
  })

  it("Member PRO expirado há mais de 5 dias: somente leitura com o CRM visível, nunca pausado", async () => {
    repository.ownerUserTypeAssignment = {
      slug: "member_pro",
      accessStartsAt: null,
      accessExpiresAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1_000).toISOString(),
    }
    repository.ownerSubscriptionStatus = "past_due"

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.mode).toBe("read_only")
    expect(access.slugs).toContain("crm")
  })

  it("Member PRO expirado: assinatura suspensa vai para leitura e cancelada segue bloqueada", async () => {
    for (const status of ["suspended", "canceled"] as const) {
      repository.ownerUserTypeAssignment = {
        slug: "member_pro",
        accessStartsAt: null,
        accessExpiresAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1_000).toISOString(),
      }
      repository.ownerSubscriptionStatus = status

      const access = await service.resolveAllowedSlugs({
        profileId: PROFILE_ID,
        managerId: MANAGER_ID,
        activeTeamId: TEAM_ID,
      })

      if (status === "suspended") {
        expect(access.mode, status).toBe("read_only")
        expect(access.slugs, status).toContain("crm")
      } else {
        expect(access.slugs, status).toEqual([])
      }
    }
  })

  it("Member PRO que ainda não começou não ganha carência: segue bloqueado", async () => {
    repository.ownerUserTypeAssignment = {
      slug: "member_pro",
      accessStartsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1_000).toISOString(),
      accessExpiresAt: new Date(Date.now() + 110 * 24 * 60 * 60 * 1_000).toISOString(),
    }
    repository.ownerSubscriptionStatus = "canceled"

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toEqual([])
  })

  it("Member PRO recém-expirado: carência de 5 dias em acesso completo, só o CRM", async () => {
    repository.ownerUserTypeAssignment = {
      slug: "member_pro",
      accessStartsAt: null,
      accessExpiresAt: new Date(Date.now() - 1_000).toISOString(),
    }
    repository.ownerSubscriptionStatus = "past_due"

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.mode).toBe("full")
    expect(access.slugs).toContain("crm")
  })

  it("libera somente CRM com exceção de grace aprovada para Member PRO expirado", async () => {
    repository.ownerUserTypeAssignment = {
      slug: "member_pro",
      accessStartsAt: null,
      accessExpiresAt: new Date(Date.now() - 1_000).toISOString(),
    }
    repository.ownerSubscriptionStatus = "past_due"
    repository.temporaryBillingGrace = true
    repository.expiredMemberProCrmGrace = true
    repository.ownerProductFeatureSlugs = ["crm"]

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toEqual(["crm"])
  })

  it("a concessão manual não libera nada além da regra: Member PRO perdido segue a carência de 5 dias, só o CRM", async () => {
    repository.ownerUserTypeAssignment = {
      slug: "member_pro",
      accessStartsAt: null,
      accessExpiresAt: new Date(Date.now() - 1_000).toISOString(),
    }
    repository.temporaryBillingGrace = true
    repository.ownerProductFeatureSlugs = ["crm"]

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toEqual(["crm"])
  })

  it("libera CRM na janela dinâmica de carência (vencimento + 5 dias) para Member PRO expirado, sem BillingAccessGrace manual", async () => {
    repository.ownerUserTypeAssignment = {
      slug: "member_pro",
      accessStartsAt: null,
      accessExpiresAt: new Date(Date.now() - 1_000).toISOString(),
    }
    repository.ownerSubscriptionStatus = "past_due"
    repository.ownerSubscriptionNextDueDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1_000)
    repository.ownerProductFeatureSlugs = ["crm"]
    // De propósito sem repository.temporaryBillingGrace/expiredMemberProCrmGrace: a janela
    // dinâmica (mesma regra de AccountAccessDecisionService) não deve depender de uma
    // BillingAccessGrace manual no banco.

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toEqual(["crm"])
  })

  it("com a carência por vencimento e a do Member PRO encerradas, o CRM fica só para leitura (não bloqueia)", async () => {
    repository.ownerUserTypeAssignment = {
      slug: "member_pro",
      accessStartsAt: null,
      accessExpiresAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1_000).toISOString(),
    }
    repository.ownerSubscriptionStatus = "past_due"
    repository.ownerSubscriptionNextDueDate = new Date(Date.now() - 6 * 24 * 60 * 60 * 1_000)
    repository.ownerProductFeatureSlugs = ["crm"]

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.mode).toBe("read_only")
    expect(access.slugs).toContain("crm")
  })

})
