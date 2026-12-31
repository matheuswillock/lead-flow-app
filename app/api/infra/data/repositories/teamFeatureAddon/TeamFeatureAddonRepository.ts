import type { TeamFeatureAddon } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type {
  ITeamFeatureAddonRepository,
  UpsertActiveTeamFeatureAddonInput,
} from "./ITeamFeatureAddonRepository"

export class TeamFeatureAddonRepository implements ITeamFeatureAddonRepository {
  async findByTeamAndFeature(
    teamId: string,
    featureSlug: string
  ): Promise<TeamFeatureAddon | null> {
    return prisma.teamFeatureAddon.findUnique({
      where: {
        teamId_featureSlug: {
          teamId,
          featureSlug,
        },
      },
    })
  }

  async findByPlatformPurchaseId(
    platformPurchaseId: string
  ): Promise<TeamFeatureAddon | null> {
    return prisma.teamFeatureAddon.findUnique({
      where: { platformPurchaseId },
    })
  }

  async findDefaultTeamIdByMasterId(masterId: string): Promise<string | null> {
    const team = await prisma.team.findFirst({
      where: { masterId, deletedAt: null },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    })
    return team?.id ?? null
  }

  async upsertActiveAddon(
    input: UpsertActiveTeamFeatureAddonInput
  ): Promise<TeamFeatureAddon> {
    return prisma.teamFeatureAddon.upsert({
      where: {
        teamId_featureSlug: {
          teamId: input.teamId,
          featureSlug: input.featureSlug,
        },
      },
      create: {
        teamId: input.teamId,
        masterProfileId: input.masterProfileId,
        featureSlug: input.featureSlug,
        productSlug: input.productSlug,
        billingCycle: input.billingCycle,
        monthlyPrice: input.monthlyPrice,
        status: input.status ?? "active",
        currentPeriodStart: input.currentPeriodStart,
        currentPeriodEnd: input.currentPeriodEnd,
        platformPurchaseId: input.platformPurchaseId ?? null,
      },
      update: {
        masterProfileId: input.masterProfileId,
        productSlug: input.productSlug,
        billingCycle: input.billingCycle,
        monthlyPrice: input.monthlyPrice,
        status: input.status ?? "active",
        currentPeriodStart: input.currentPeriodStart,
        currentPeriodEnd: input.currentPeriodEnd,
        platformPurchaseId: input.platformPurchaseId ?? null,
      },
    })
  }

  async listActiveByMasterProfileId(
    masterProfileId: string,
    now: Date = new Date()
  ): Promise<TeamFeatureAddon[]> {
    return prisma.teamFeatureAddon.findMany({
      where: {
        masterProfileId,
        status: "active",
        currentPeriodEnd: { gt: now },
      },
      orderBy: { createdAt: "asc" },
    })
  }
}

export const teamFeatureAddonRepository = new TeamFeatureAddonRepository()
