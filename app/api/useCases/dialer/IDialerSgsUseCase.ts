import type {
  DialerCreateCampaignInput,
  DialerUpdateCampaignInput,
} from "@/lib/dialer-provider/contracts"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { Output } from "@/lib/output"

export interface DialerSgsPeriodInput {
  readonly from?: string
  readonly to?: string
}

export interface DialerSgsCallsFilterInput extends DialerSgsPeriodInput {
  readonly search?: string
  readonly page?: number
  readonly pageSize?: number
}

export interface IDialerSgsUseCase {
  getOverview(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output>
  getLive(access: TeamAccess): Promise<Output>
  getRadar(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output>
  updateRadarRules(access: TeamAccess, rawRules: Record<string, unknown>): Promise<Output>
  listCalls(access: TeamAccess, filters: DialerSgsCallsFilterInput): Promise<Output>
  listCampaigns(access: TeamAccess): Promise<Output>
  createCampaign(access: TeamAccess, input: DialerCreateCampaignInput): Promise<Output>
  updateCampaign(
    access: TeamAccess,
    campaignId: number,
    input: DialerUpdateCampaignInput,
  ): Promise<Output>
  getRecordingAccess(access: TeamAccess, callLogId: string): Promise<Output>
}
