import type {
  DialerCampaign,
  DialerCreateCampaignInput,
  DialerMailingList,
  DialerQualification,
  DialerUpdateCampaignInput,
} from "@/lib/dialer-provider/contracts"
import type { DialerAgentState } from "@/lib/dialer-provider/types"

export interface DialerSgsCallItem {
  readonly id: string
  readonly teamId: string
  readonly leadId: string | null
  readonly profileId: string | null
  readonly externalCallId: string | null
  readonly externalCallSid: string
  readonly externalCampaignId: number | null
  readonly externalAgentId: number | null
  readonly phone: string
  readonly direction: "MANUAL" | "PREDICTIVE" | "INBOUND"
  readonly status: string
  readonly qualificationId: number | null
  readonly qualificationName: string | null
  readonly isDmc: boolean
  readonly isConversion: boolean
  readonly speakingSeconds: number
  readonly startedAt: string
  readonly endedAt: string | null
}

export interface DialerSgsCallsPage {
  readonly items: readonly DialerSgsCallItem[]
  readonly total: number
  readonly page: number
  readonly pageSize: number
}

export interface DialerSgsRecordingAccess {
  readonly url: string
  readonly expiresAt?: string | null
  readonly contentType?: string | null
}

export interface DialerSgsAgentSummaryItem {
  readonly seatId: string
  readonly externalAgentId: number
  readonly profileId: string | null
  readonly agentName: string
  readonly extensionNumber: string | null
  readonly currentState: DialerAgentState
  readonly totalCalls: number
  readonly connectedCalls: number
  readonly dmcCalls: number
  readonly conversionCalls: number
  readonly totalSpeakingSeconds: number
}

export interface DialerSgsLoginSnapshotItem {
  readonly id: string
  readonly externalAgentId: number
  readonly agentName: string
  readonly snapshotDate: string
  readonly speakingSeconds: number
  readonly totalCalls: number
  readonly connectedCalls: number
  readonly dmcCount: number
  readonly conversionCount: number
}

export interface DialerOperacaoState {
  readonly isLoading: boolean
  readonly isLoadingCalls: boolean
  readonly isMutatingCampaign: boolean
  readonly errorMessage: string | null
  readonly search: string
  readonly page: number
  readonly pageSize: number
  readonly calls: DialerSgsCallsPage | null
  readonly campaigns: readonly DialerCampaign[]
  readonly lists: readonly DialerMailingList[]
  readonly qualifications: readonly DialerQualification[]
  readonly agents: readonly DialerSgsAgentSummaryItem[]
  readonly loginSnapshots: readonly DialerSgsLoginSnapshotItem[]
  readonly activeRecordingCallId: string | null
  readonly activeRecording: DialerSgsRecordingAccess | null
  readonly loadingRecordingCallId: string | null
}

export interface DialerOperacaoActions {
  readonly setSearch: (value: string) => void
  readonly setPage: (page: number) => void
  readonly refreshAll: () => Promise<void>
  readonly loadRecording: (callLogId: string) => Promise<void>
  readonly clearRecording: () => void
  readonly createCampaign: (input: DialerCreateCampaignInput) => Promise<boolean>
  readonly updateCampaign: (
    campaignId: number,
    input: DialerUpdateCampaignInput,
  ) => Promise<boolean>
}

export type DialerOperacaoContextValue = DialerOperacaoState & DialerOperacaoActions
