import type { Output } from "@/lib/output"

export interface IBackofficeMonthlyPixOfferUseCase {
  list(): Promise<Output>
  setEnabled(input: { profileId: string; enabled: boolean }): Promise<Output>
}
