import type { DialerSgsPeriodPreset } from "../../../ao-vivo/features/context/DialerAoVivoTypes"
import type {
  DialerSgsCallItem,
  DialerSgsRecordingAccess,
} from "../../../operacao/features/context/DialerOperacaoTypes"

export interface DialerRankingRow {
  readonly externalAgentId: number
  readonly profileId: string | null
  readonly agentName: string
  readonly extensionNumber: string | null
  readonly totalCalls: number
  readonly connectedCalls: number
  readonly dmcCalls: number
  readonly conversionCalls: number
  readonly totalSpeakingSeconds: number
  readonly avgSpeakingSeconds: number
  readonly connectionRatePct: number
  readonly conversionRatePct: number
}

export interface DialerExecutiveDayRow {
  readonly date: string
  readonly totalCalls: number
  readonly connectedCalls: number
  readonly dmcCalls: number
  readonly conversionCalls: number
  readonly speakingSeconds: number
}

export interface DialerExecutiveShortMeeting {
  readonly id: string
  readonly leadId?: string | null
  readonly startedAt: string
  readonly phone: string
  readonly speakingSeconds: number
  readonly agentName: string
}

export interface DialerExecutiveData {
  readonly from: string
  readonly to: string
  readonly summary: {
    readonly totalCalls: number
    readonly connectedCalls: number
    readonly dmcCalls: number
    readonly conversionCalls: number
    readonly totalSpeakingSeconds: number
    readonly connectionRatePct: number
    readonly dmcRatePct: number
    readonly conversionOnDmcPct: number
    readonly avgMeetingDurationSeconds?: number
    readonly shortMeetingsCount?: number
    readonly callsPerMeeting?: number
    readonly dmcPerMeeting?: number
    readonly mobilePct?: number
  }
  readonly dailySeries: readonly DialerExecutiveDayRow[]
  readonly shortMeetings?: readonly DialerExecutiveShortMeeting[]
  readonly meetingsByWeekdayHour?: ReadonlyArray<{ readonly slot: string; readonly count: number }>
}

export interface DialerAgentCallRow extends DialerSgsCallItem {
  readonly agentName: string
}

export interface DialerDesempenhoState {
  readonly isLoading: boolean
  readonly errorMessage: string | null
  readonly periodPreset: DialerSgsPeriodPreset
  readonly ranking: readonly DialerRankingRow[]
  readonly executive: DialerExecutiveData | null
  readonly meetings: readonly DialerAgentCallRow[]
  readonly monitoring: readonly DialerAgentCallRow[]
  readonly activeRecordingCallId: string | null
  readonly activeRecording: DialerSgsRecordingAccess | null
  readonly loadingRecordingCallId: string | null
}

export interface DialerDesempenhoActions {
  readonly setPeriodPreset: (preset: DialerSgsPeriodPreset) => void
  readonly refreshAll: () => Promise<void>
  readonly loadRecording: (callLogId: string) => Promise<void>
  readonly clearRecording: () => void
}

export type DialerDesempenhoContextValue = DialerDesempenhoState & DialerDesempenhoActions
