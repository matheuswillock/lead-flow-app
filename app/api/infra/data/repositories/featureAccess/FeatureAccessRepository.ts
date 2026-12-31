import { prisma } from "@/app/api/infra/data/prisma"
import type {
  BackofficeFeatureGrant,
  Profile,
  ProfileSubscription,
} from "@prisma/client"
import type {
  ActiveFeatureRecord,
  ActiveUserSubscriptionRecord,
  IFeatureAccessRepository,
  OwnerUserTypeAssignment,
  UserRoleInfo,
  BetaEligibilityContext,
} from "./IFeatureAccessRepository"

const activeFeatureSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  parentId: true,
  inheritParentSettings: true,
  betaEnabled: true,
  comingSoonEnabled: true,
  waitlistEnabled: true,
  chargeDuringBeta: true,
  accessMode: true,
  defaultAccessLevel: true,
  billedSeparately: true,
  productSlug: true,
} as const

export class FeatureAccessRepository implements IFeatureAccessRepository {
  async listActiveFeatures(): Promise<ActiveFeatureRecord[]> {
    try {
      return await prisma.backofficeFeature.findMany({
        where: { isActive: true },
        select: {
          ...activeFeatureSelect,
          accessRules: {
            select: {
              principal: true,
              accessLevel: true,
            },
          },
        },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      })
    } catch (error) {
      if (this.isMissingAccessRulesTable(error)) {
        const features = await prisma.backofficeFeature.findMany({
          where: { isActive: true },
          select: activeFeatureSelect,
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        })
        return features.map((feature) => ({ ...feature, accessRules: [] }))
      }
      throw error
    }
  }

  async findOwnerProfile(
    ownerProfileId: string
  ): Promise<Pick<
    Profile,
    "hasPermanentSubscription" | "subscriptionStatus" | "subscriptionNextDueDate"
  > | null> {
    return prisma.profile.findUnique({
      where: { id: ownerProfileId },
      select: {
        hasPermanentSubscription: true,
        subscriptionStatus: true,
        // Fallback do degrau de inadimplência: o webhook do Asaas grava a due
        // date aqui, não na ProfileSubscription — ver `resolveEffectiveNextDueDate`.
        subscriptionNextDueDate: true,
      },
    })
  }

  async findOwnerProfileSubscription(
    ownerProfileId: string
  ): Promise<
    (Pick<
      ProfileSubscription,
      "hasPermanentSubscription" | "subscriptionStatus" | "subscriptionNextDueDate"
    > & {
      product: { featureSlugs: string[] } | null
    }) | null
  > {
    return prisma.profileSubscription.findUnique({
      where: { profileId: ownerProfileId },
      select: {
        hasPermanentSubscription: true,
        subscriptionStatus: true,
        subscriptionNextDueDate: true,
        product: { select: { featureSlugs: true } },
      },
    })
  }

  async listActiveUserSubscriptions(profileId: string): Promise<ActiveUserSubscriptionRecord[]> {
    const now = new Date()
    return prisma.backofficeUserSubscription.findMany({
      where: {
        profileId,
        status: "active",
        OR: [{ endDate: null }, { endDate: { gte: now } }],
      },
      select: {
        product: {
          select: { featureSlugs: true },
        },
      },
    })
  }

  async hasActiveTemporaryBillingGrace(teamId: string): Promise<boolean> {
    const grace = await prisma.billingAccessGrace.findFirst({
      where: {
        teamId,
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { id: true },
    })
    return Boolean(grace)
  }

  async hasActiveExpiredMemberProCrmGrace(teamId: string): Promise<boolean> {
    const grace = await prisma.billingAccessGrace.findFirst({
      where: {
        teamId,
        isActive: true,
        allowExpiredMemberProCrm: true,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    })
    return Boolean(grace)
  }

  async listActiveBetaGrantsForProfile(
    profileId: string
  ): Promise<Array<Pick<BackofficeFeatureGrant, "featureId">>> {
    return prisma.backofficeFeatureGrant.findMany({
      where: {
        profileId,
        grantType: "BETA",
        isActive: true,
      },
      select: { featureId: true },
    })
  }

  async resolveBetaEligibleFeatureIds(ctx: BetaEligibilityContext): Promise<Set<string>> {
    return this.resolveScopedGrantFeatureIds(ctx, "BETA")
  }

  async resolveExemptFeatureIds(ctx: BetaEligibilityContext): Promise<Set<string>> {
    return this.resolveScopedGrantFeatureIds(ctx, "EXEMPT")
  }

  async listActiveTeamAddonSlugs(teamId: string): Promise<Set<string>> {
    if (!teamId) return new Set()
    const addons = await prisma.teamFeatureAddon.findMany({
      where: {
        teamId,
        status: "active",
        currentPeriodEnd: { gte: new Date() },
      },
      select: { featureSlug: true },
    })
    return new Set(addons.map((item) => item.featureSlug))
  }

  private async resolveScopedGrantFeatureIds(
    ctx: BetaEligibilityContext,
    grantType: "BETA" | "EXEMPT"
  ): Promise<Set<string>> {
    const eligible = new Set<string>()
    const grantOwnerId = ctx.isMaster ? ctx.profileId : ctx.managerId

    if (!grantOwnerId) {
      return eligible
    }

    const grants = await prisma.backofficeFeatureGrant.findMany({
      where: {
        profileId: grantOwnerId,
        grantType,
        isActive: true,
      },
      select: {
        featureId: true,
        betaTeamScope: true,
        teams: {
          select: { teamId: true },
        },
      },
    })

    for (const grant of grants) {
      if (grant.betaTeamScope === "ALL_TEAMS") {
        eligible.add(grant.featureId)
        continue
      }

      // SPECIFIC_TEAMS: master e membros só são elegíveis com activeTeamId
      // presente na lista BackofficeFeatureGrantTeam do grant.
      if (!ctx.activeTeamId) {
        continue
      }

      const scopedTeamIds = grant.teams.map((item) => item.teamId)
      if (scopedTeamIds.includes(ctx.activeTeamId)) {
        eligible.add(grant.featureId)
      }
    }

    return eligible
  }

  async findCurrentUserRoleInfo(profileId: string): Promise<UserRoleInfo | null> {
    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: {
        isMaster: true,
        activeTeamId: true,
      },
    })
    if (!profile) return null

    const membership = profile.activeTeamId
      ? await prisma.teamMember.findUnique({
          where: {
            teamId_profileId: {
              teamId: profile.activeTeamId,
              profileId,
            },
          },
          select: {
            role: true,
            functions: true,
            canManageAccountTeams: true,
            canCreateAccountUsers: true,
            team: {
              select: {
                masterId: true,
              },
            },
          },
        })
      : null

    const isTeamMaster =
      membership !== null && membership.team.masterId === profileId

    return {
      isMaster: isTeamMaster,
      role: membership?.role ?? "operator",
      functions: (membership?.functions ?? []) as string[],
      canManageAccountTeams:
        membership?.role === "manager" && membership.canManageAccountTeams === true,
      canCreateAccountUsers:
        membership?.role === "manager" && membership.canCreateAccountUsers === true,
      userTypeSlug: "common",
      memberProActive: false,
      memberProExpiresAt: null,
      activeTeamId: profile.activeTeamId,
    }
  }

  async findUserTypeAssignment(ownerProfileId: string): Promise<OwnerUserTypeAssignment | null> {
    const assignment = await prisma.profileUserTypeAssignment.findUnique({
      where: { profileId: ownerProfileId },
      select: {
        accessStartsAt: true,
        accessExpiresAt: true,
        userType: { select: { slug: true } },
      },
    })
    if (!assignment || !assignment.userType) return null

    return {
      slug: assignment.userType.slug,
      accessStartsAt: assignment.accessStartsAt ? assignment.accessStartsAt.toISOString() : null,
      accessExpiresAt: assignment.accessExpiresAt ? assignment.accessExpiresAt.toISOString() : null,
    }
  }

  async findTeamMasterId(teamId: string): Promise<string | null> {
    const team = await prisma.team.findFirst({
      where: { id: teamId, deletedAt: null },
      select: { masterId: true },
    })
    return team?.masterId ?? null
  }

  private isMissingAccessRulesTable(error: unknown): boolean {
    const parsed = error as { code?: string; meta?: { table?: string } }
    return (
      parsed?.code === "P2021" &&
      parsed?.meta?.table === "public.backoffice_feature_access_rules"
    )
  }
}

export const featureAccessRepository = new FeatureAccessRepository()
