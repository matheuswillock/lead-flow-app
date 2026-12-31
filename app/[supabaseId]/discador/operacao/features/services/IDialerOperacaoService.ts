import type {
  DialerCampaign,
  DialerCreateCampaignInput,
  DialerMailingList,
  DialerQualification,
  DialerUpdateCampaignInput,
} from "@/lib/dialer-provider/contracts"
import type {
  DialerSgsAgentSummaryItem,
  DialerSgsCallsPage,
  DialerSgsLoginSnapshotItem,
  DialerSgsRecordingAccess,
} from "../context/DialerOperacaoTypes"

export interface DialerSgsCallsQuery {
  readonly search?: string
  readonly page: number
  readonly pageSize: number
}

export interface IDialerOperacaoService {
  listCalls(teamId: string, query: DialerSgsCallsQuery): Promise<DialerSgsCallsPage>
  listCampaigns(teamId: string): Promise<readonly DialerCampaign[]>
  createCampaign(teamId: string, input: DialerCreateCampaignInput): Promise<DialerCampaign>
  updateCampaign(
    teamId: string,
    campaignId: number,
    input: DialerUpdateCampaignInput,
  ): Promise<DialerCampaign>
  listLists(teamId: string): Promise<readonly DialerMailingList[]>
  listQualifications(teamId: string): Promise<readonly DialerQualification[]>
  listAgents(teamId: string): Promise<readonly DialerSgsAgentSummaryItem[]>
  listLoginSnapshots(teamId: string): Promise<readonly DialerSgsLoginSnapshotItem[]>
  getRecordingAccess(teamId: string, callLogId: string): Promise<DialerSgsRecordingAccess>
}
