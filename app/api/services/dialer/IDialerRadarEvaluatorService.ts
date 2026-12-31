import type { DialerAgentLiveStatus } from "@/lib/dialer-provider/contracts"

export interface DialerRadarRulesConfig {
  readonly minDailyHours: number
  readonly dailyConversionTarget: number
  readonly maxPauseMinutesPerDay: number
  readonly minTmaSeconds: number
  readonly maxTmaSeconds: number
  readonly minConnectionRatePct: number
  readonly minDmcRatePct: number
  readonly minConversionOnDmcPct: number
  readonly minDailyCalls: number
  readonly maxIdleMinutesContinuous: number
  readonly maxAcwSecondsAvg: number
  readonly maxManualSharePct: number
  readonly maxOfflineSharePct: number
  readonly minDmcPerHour: number
  readonly minConnectedCallsPerDay: number
}

export interface DialerRadarAgentInput {
  readonly externalAgentId: number
  readonly profileId: string | null
  readonly totalCalls: number
  readonly connectedCalls: number
  readonly dmcCalls: number
  readonly conversionCalls: number
  readonly totalSpeakingSeconds: number
  readonly liveStatus: DialerAgentLiveStatus | null
}

export interface DialerRadarAlert {
  readonly ruleId: string
  readonly ruleNumber: number
  readonly title: string
  readonly severity: "critical" | "warning"
  readonly externalAgentId: number
  readonly profileId: string | null
  readonly measuredValue: number
  readonly thresholdValue: number
  readonly message: string
}

export interface IDialerRadarEvaluatorService {
  normalizeRules(raw?: Record<string, unknown> | null): DialerRadarRulesConfig
  evaluate(
    agents: readonly DialerRadarAgentInput[],
    rules: DialerRadarRulesConfig,
    periodDays: number,
  ): DialerRadarAlert[]
}
