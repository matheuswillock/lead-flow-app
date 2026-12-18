import { beforeEach, describe, expect, it, mock } from "bun:test"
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
const EMAIL_FEATURE_ID = "feature-email"
const EMAIL_CAMPAIGNS_FEATURE_ID = "feature-email-campaigns"

function makeFeature(
  overrides: Partial<ActiveFeatureRecord> = {}
): ActiveFeatureRecord {
  return {
    id: EMAIL_FEATURE_ID,
    slug: "email",
    name: "Email",
    parentId: null,
    inheritParentSettings: false,
    betaEnabled: true,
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
  betaEligibleFeatureIds = new Set<string>()
  currentUserRole = makeUserRole()
  teamMasterId = PROFILE_ID

  async listActiveFeatures() {
    return this.features
  }

  async findOwnerProfile() {
    return {
      hasPermanentSubscription: false,
      subscriptionStatus: "active" as const,
      subscriptionNextDueDate: null,
    }
  }

  async findOwnerProfileSubscription() {
    return {
      hasPermanentSubscription: false,
      subscriptionStatus: "active" as const,
      subscriptionNextDueDate: null,
      product: null,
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
    return false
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
    return null
  }

  async findTeamMasterId() {
    return this.teamMasterId
  }
}

describe("FeatureAccessService.resolveAllowedSlugs beta gate", () => {
  let repository: FakeFeatureAccessRepository
  let service: InstanceType<typeof FeatureAccessService>

  beforeEach(() => {
    repository = new FakeFeatureAccessRepository()
    service = new FeatureAccessService(repository)
  })

  it("bloqueia feature PUBLIC em beta quando o time não está elegível no Grupo Beta", async () => {
    repository.features = [makeFeature()]

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).not.toContain("email")
    expect(access.betaSlugs).not.toContain("email")
    expect(access.betaLabelSlugs).not.toContain("email")
  })

  it("bloqueia feature ADDON em beta mesmo quando existe produto pago mas o time não está elegível", async () => {
    repository.features = [
      makeFeature({
        accessMode: "ADDON",
        productSlug: "email",
      }),
    ]
    repository.ownerSubscriptions = [{ product: { featureSlugs: ["email"] } }]

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).not.toContain("email")
    expect(access.betaSlugs).not.toContain("email")
    expect(access.betaLabelSlugs).not.toContain("email")
  })

  it("libera feature ADDON em beta quando há produto pago e o time está elegível", async () => {
    repository.features = [
      makeFeature({
        id: EMAIL_CAMPAIGNS_FEATURE_ID,
        slug: "email-campaigns",
        accessMode: "ADDON",
        productSlug: "email",
      }),
    ]
    repository.ownerSubscriptions = [{ product: { featureSlugs: ["email"] } }]
    repository.betaEligibleFeatureIds = new Set([EMAIL_CAMPAIGNS_FEATURE_ID])

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.slugs).toContain("email-campaigns")
    expect(access.betaSlugs).toContain("email-campaigns")
    expect(access.betaLabelSlugs).toContain("email-campaigns")
  })

  it("resolve o acesso beta público do time usando o master como dono da elegibilidade", async () => {
    repository.features = [
      makeFeature({
        id: "feature-landing-pages",
        slug: "email-landing-pages",
        accessMode: "ADDON",
        parentId: EMAIL_FEATURE_ID,
        inheritParentSettings: false,
        accessRules: [{ principal: "MANAGER", accessLevel: "FULL" }],
      }),
    ]
    repository.betaEligibleFeatureIds = new Set(["feature-landing-pages"])

    await expect(
      service.hasTeamFeatureAccess({ teamId: TEAM_ID, featureSlug: "email-landing-pages" }),
    ).resolves.toBe(true)

    expect(repository.teamMasterId).toBe(PROFILE_ID)
  })

  it("expõe feature com waitlistEnabled=true em waitlistSlugs e a mantém fora de slugs e betaSlugs", async () => {
    repository.features = [
      makeFeature({
        id: "feature-discador",
        slug: "discador",
        name: "Discador",
        description: "Discador integrado ao CRM",
        betaEnabled: false,
        waitlistEnabled: true,
        accessMode: "PAID",
        productSlug: "crm",
      }),
    ]
    repository.ownerSubscriptions = [{ product: { featureSlugs: ["crm"] } }]

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.waitlistSlugs).toContain("discador")
    expect(access.waitlistFeatures).toEqual([
      { slug: "discador", name: "Discador", description: "Discador integrado ao CRM" },
    ])
    expect(access.slugs).not.toContain("discador")
    expect(access.betaSlugs).not.toContain("discador")
    expect(access.betaLabelSlugs).not.toContain("discador")
  })

  it("mantém a lista de espera sem badge Em breve quando comingSoonEnabled está desativado", async () => {
    repository.features = [
      makeFeature({
        id: "feature-discador",
        slug: "discador",
        name: "Discador",
        betaEnabled: false,
        waitlistEnabled: true,
        comingSoonEnabled: false,
        accessMode: "PAID",
        productSlug: "crm",
      }),
    ]

    const access = await service.resolveAllowedSlugs({
      profileId: PROFILE_ID,
      managerId: MANAGER_ID,
      activeTeamId: TEAM_ID,
    })

    expect(access.waitlistSlugs).toContain("discador")
    expect(access.comingSoonSlugs).not.toContain("discador")
  })
})
