import type { BackofficeWaitlistOverviewData } from "../context/BackofficeFeatureWaitlistTypes"

export interface IBackofficeFeatureWaitlistService {
  getOverview(featureId?: string | null): Promise<BackofficeWaitlistOverviewData>
  removeEntry(id: string): Promise<void>
}
