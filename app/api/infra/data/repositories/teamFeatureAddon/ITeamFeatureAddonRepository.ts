import type { TeamFeatureAddon, TeamFeatureAddonStatus } from "@prisma/client"

export type UpsertActiveTeamFeatureAddonInput = {
  teamId: string
  masterProfileId: string
  featureSlug: string
  productSlug: string
  billingCycle: string
  monthlyPrice: number
  currentPeriodStart: Date
  currentPeriodEnd: Date
  platformPurchaseId?: string | null
  status?: TeamFeatureAddonStatus
}

export interface ITeamFeatureAddonRepository {
  findByTeamAndFeature(teamId: string, featureSlug: string): Promise<TeamFeatureAddon | null>
  findByPlatformPurchaseId(platformPurchaseId: string): Promise<TeamFeatureAddon | null>
  findDefaultTeamIdByMasterId(masterId: string): Promise<string | null>
  upsertActiveAddon(input: UpsertActiveTeamFeatureAddonInput): Promise<TeamFeatureAddon>
  listActiveByMasterProfileId(masterProfileId: string, now?: Date): Promise<TeamFeatureAddon[]>
}
