import type {
  DialerRadarAlert,
  DialerRadarRulesConfig,
} from "@/app/api/services/dialer/IDialerRadarEvaluatorService"
import type { DialerAgentState } from "@/lib/dialer-provider/types"

export type DialerSgsPeriodPreset = "today" | "7d" | "30d"

export interface DialerSgsOverviewData {
  readonly from: string
  readonly to: string
  readonly assignedSeatsCount: number
  readonly totalCalls: number
  readonly connectedCalls: number
  readonly dmcCalls: number
  readonly conversionCalls: number
  readonly totalSpeakingSeconds: number
  readonly avgSpeakingSeconds: number
  readonly connectionRatePct: number
  readonly dmcRatePct: number
  readonly byQualification: ReadonlyArray<{ readonly name: string; readonly count: number }>
}

export interface DialerSgsLiveAgent {
  readonly seatId: string
  readonly externalAgentId: number
  readonly profileId: string | null
  readonly extensionNumber: string | null
  readonly state: DialerAgentState
  readonly campaignId: number | null
  readonly campaignName: string | null
  readonly callSid: string | null
  readonly startedAt: string | null
  readonly todayConnected?: number
  readonly todayDmc?: number
  readonly todayConversions?: number
  readonly todayConversionPct?: number
  readonly todaySpeakingSeconds?: number
}

export interface DialerSgsLiveData {
  readonly realtimeTopic: string
  readonly agents: readonly DialerSgsLiveAgent[]
}

export interface DialerSgsRadarData {
  readonly rules: DialerRadarRulesConfig
  readonly alerts: readonly DialerRadarAlert[]
  readonly evaluatedAgentsCount: number
}

export interface DialerAoVivoState {
  readonly isLoading: boolean
  readonly isRefreshing: boolean
  readonly isSavingRules: boolean
  readonly errorMessage: string | null
  readonly periodPreset: DialerSgsPeriodPreset
  readonly overview: DialerSgsOverviewData | null
  readonly live: DialerSgsLiveData | null
  readonly radar: DialerSgsRadarData | null
}

export interface DialerAoVivoActions {
  readonly setPeriodPreset: (preset: DialerSgsPeriodPreset) => void
  readonly refreshAll: () => Promise<void>
  readonly refreshLive: () => Promise<void>
  readonly saveRadarRules: (rules: DialerRadarRulesConfig) => Promise<boolean>
}

export type DialerAoVivoContextValue = DialerAoVivoState & DialerAoVivoActions
