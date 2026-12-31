import type {
  DialerAgentLiveStatus,
  DialerCampaign,
  DialerQualification,
  DialerSipRegistrationConfig,
} from "@/lib/dialer-provider/contracts"
import type {
  DialerAudioDevicePreferences,
  DialerAudioStatus,
} from "@/lib/dialer-provider/sip-client"

export type DialerOperatorSubView = "auto" | "schedules" | "performance" | "logs"

export interface DialerOperatorWorkBreakInterval {
  readonly id: number
  readonly name: string
  readonly minutes: number
}

export interface DialerOperatorScheduleItem {
  readonly id: string | number
  readonly scheduledAt: string
  readonly contactName: string
  readonly phone: string
  readonly note: string | null
}

export interface DialerOperatorCallHistoryItem {
  readonly id: string
  readonly phone: string
  readonly identifier: string | null
  readonly protocol: string | null
  readonly qualificationName: string | null
  readonly qualificationColor: string | null
  readonly isDmc: boolean
  readonly isConversion: boolean
  readonly speakingSeconds: number
  readonly occurredAt: string
}

export interface DialerOperatorSeatInfo {
  readonly id: string
  readonly externalAgentId: number
  readonly extensionNumber: string | null
  readonly telephonyId: string | null
}

export interface DialerOperatorSessionData {
  readonly enabled: boolean
  readonly reason?: string
  readonly canSelectCampaign: boolean
  readonly seat?: DialerOperatorSeatInfo
  readonly sipConfig?: DialerSipRegistrationConfig | null
  readonly realtimeTopic?: string
  readonly campaigns?: DialerCampaign[]
  readonly qualifications?: DialerQualification[]
  readonly status?: DialerAgentLiveStatus
}

export interface DialerOperatorLeadData {
  readonly id: string
  readonly name: string
  readonly email: string | null
  readonly phone: string | null
  readonly notes: string | null
  readonly status: string | null
}

export interface DialerOperatorEventLogItem {
  readonly id: string
  readonly label: string
  readonly occurredAt: string
}

export interface DialerOperatorContextValue {
  readonly isLoading: boolean
  readonly isSubmitting: boolean
  readonly errorMessage: string | null
  readonly session: DialerOperatorSessionData | null
  readonly status: DialerAgentLiveStatus | null
  readonly audioStatus: DialerAudioStatus
  readonly audioMuted: boolean
  readonly audioMessage: string | null
  readonly matchedLead: DialerOperatorLeadData | null
  readonly isLoadingLead: boolean
  readonly keepManualModeOnFinish: boolean
  readonly eventLogs: DialerOperatorEventLogItem[]
  readonly activeSubView: DialerOperatorSubView
  readonly setActiveSubView: (view: DialerOperatorSubView) => void
  readonly qualifications: readonly DialerQualification[]
  readonly workBreakIntervals: readonly DialerOperatorWorkBreakInterval[]
  readonly schedules: readonly DialerOperatorScheduleItem[]
  readonly todayCalls: readonly DialerOperatorCallHistoryItem[]
  readonly currentBreakName: string | null
  readonly currentBreakMinutes: number
  readonly activeCallPhone: string | null
  readonly activeRecordingCallId: string | null
  readonly activeRecordingUrl: string | null
  readonly loadingRecordingCallId: string | null
  readonly loadRecording: (callIdOrSid: string) => Promise<void>
  readonly clearRecording: () => void
  readonly refreshWaitingData: () => Promise<void>
  readonly refreshSession: () => Promise<void>
  readonly connectAudio: () => Promise<void>
  readonly setAudioDevices: (devices: DialerAudioDevicePreferences) => void
  readonly disconnectAudio: () => void
  readonly toggleMute: () => void
  readonly sendDtmf: (digit: string) => void
  readonly loginCampaign: (campaignId: number, mode?: "dialer" | "manual") => Promise<boolean>
  readonly logoutCampaign: () => Promise<boolean>
  readonly toggleManualMode: (enter: boolean) => Promise<boolean>
  readonly dialPhone: (phone: string, scheduleId?: number) => Promise<boolean>
  readonly hangupCall: () => Promise<boolean>
  readonly qualifyCall: (input: {
    callId: string
    qualificationId: number
    note?: string
    scheduleAt?: string
    schedulePhone?: string
    isManual?: boolean
  }) => Promise<boolean>
  readonly enterWorkBreak: (intervalId: number, name?: string, minutes?: number) => Promise<boolean>
  readonly exitWorkBreak: () => Promise<boolean>
  readonly lookupLeadByPhone: (phone: string) => Promise<void>
  readonly saveLead: (input: {
    leadId?: string | null
    name: string
    phone: string
    email?: string | null
    notes?: string | null
  }) => Promise<boolean>
}
