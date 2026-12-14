import type { Output } from "@/lib/output"

export interface IBackofficeFeatureWaitlistUseCase {
  getOverview(params?: { featureId?: string | null }): Promise<Output>
  removeEntry(id: string): Promise<Output>
}
