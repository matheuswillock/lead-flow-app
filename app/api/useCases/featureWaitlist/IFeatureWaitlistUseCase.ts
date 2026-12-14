import type { Output } from "@/lib/output"

export interface FeatureWaitlistAccessContext {
  profileId: string
  teamId: string
  isMaster: boolean
  role: string
}

export interface GetFeatureWaitlistStatusInput extends FeatureWaitlistAccessContext {
  featureSlug: string
}

export interface JoinFeatureWaitlistInput extends FeatureWaitlistAccessContext {
  featureSlug: string
  contactPhone?: string | null
  notes?: string | null
}

export interface IFeatureWaitlistUseCase {
  getStatus(input: GetFeatureWaitlistStatusInput): Promise<Output>
  join(input: JoinFeatureWaitlistInput): Promise<Output>
}
