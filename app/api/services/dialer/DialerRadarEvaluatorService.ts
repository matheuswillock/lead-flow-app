import type {
  DialerRadarAgentInput,
  DialerRadarAlert,
  DialerRadarRulesConfig,
  IDialerRadarEvaluatorService,
} from "./IDialerRadarEvaluatorService"

export const DEFAULT_DIALER_RADAR_RULES: DialerRadarRulesConfig = {
  minDailyHours: 6,
  dailyConversionTarget: 5,
  maxPauseMinutesPerDay: 45,
  minTmaSeconds: 45,
  maxTmaSeconds: 480,
  minConnectionRatePct: 25,
  minDmcRatePct: 12,
  minConversionOnDmcPct: 10,
  minDailyCalls: 80,
  maxIdleMinutesContinuous: 15,
  maxAcwSecondsAvg: 60,
  maxManualSharePct: 35,
  maxOfflineSharePct: 25,
  minDmcPerHour: 3,
  minConnectedCallsPerDay: 20,
}

function readPositiveNumber(
  raw: Record<string, unknown> | null | undefined,
  key: keyof DialerRadarRulesConfig,
): number {
  const val = raw?.[key]
  if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
    return val
  }
  return DEFAULT_DIALER_RADAR_RULES[key]
}

interface RuleCheck {
  readonly ruleNumber: number
  readonly ruleId: string
  readonly title: string
  readonly severity: "critical" | "warning"
  readonly evaluate: (
    agent: DialerRadarAgentInput,
    rules: DialerRadarRulesConfig,
    periodDays: number,
  ) => { triggered: boolean; measured: number; threshold: number; message: string }
}

const RADAR_RULES: readonly RuleCheck[] = [
  {
    ruleNumber: 1,
    ruleId: "min_daily_calls",
    title: "Volume mínimo de ligações",
    severity: "critical",
    evaluate: (a, r, days) => {
      const target = r.minDailyCalls * days
      return {
        triggered: a.totalCalls < target,
        measured: a.totalCalls,
        threshold: target,
        message: `Realizou ${a.totalCalls} ligações (meta mínima: ${target}).`,
      }
    },
  },
  {
    ruleNumber: 2,
    ruleId: "min_connected_calls",
    title: "Mínimo de ligações atendidas",
    severity: "warning",
    evaluate: (a, r, days) => {
      const target = r.minConnectedCallsPerDay * days
      return {
        triggered: a.connectedCalls < target,
        measured: a.connectedCalls,
        threshold: target,
        message: `${a.connectedCalls} atendidas (esperado: ${target}).`,
      }
    },
  },
  {
    ruleNumber: 3,
    ruleId: "daily_conversion_target",
    title: "Meta de conversões/agendamentos",
    severity: "critical",
    evaluate: (a, r, days) => {
      const target = r.dailyConversionTarget * days
      return {
        triggered: a.conversionCalls < target,
        measured: a.conversionCalls,
        threshold: target,
        message: `${a.conversionCalls} conversões no período (meta: ${target}).`,
      }
    },
  },
  {
    ruleNumber: 4,
    ruleId: "min_connection_rate",
    title: "Taxa de conexão abaixo do piso",
    severity: "warning",
    evaluate: (a, r) => {
      const rate = a.totalCalls > 0 ? Math.round((a.connectedCalls / a.totalCalls) * 100) : 0
      return {
        triggered: a.totalCalls >= 10 && rate < r.minConnectionRatePct,
        measured: rate,
        threshold: r.minConnectionRatePct,
        message: `Taxa de conexão em ${rate}% (piso: ${r.minConnectionRatePct}%).`,
      }
    },
  },
  {
    ruleNumber: 5,
    ruleId: "min_dmc_rate",
    title: "Taxa de DMC (decisor) baixa",
    severity: "warning",
    evaluate: (a, r) => {
      const rate = a.totalCalls > 0 ? Math.round((a.dmcCalls / a.totalCalls) * 100) : 0
      return {
        triggered: a.totalCalls >= 10 && rate < r.minDmcRatePct,
        measured: rate,
        threshold: r.minDmcRatePct,
        message: `Taxa de DMC em ${rate}% (piso: ${r.minDmcRatePct}%).`,
      }
    },
  },
  {
    ruleNumber: 6,
    ruleId: "min_conversion_on_dmc",
    title: "Conversão sobre DMC abaixo do esperado",
    severity: "critical",
    evaluate: (a, r) => {
      const rate = a.dmcCalls > 0 ? Math.round((a.conversionCalls / a.dmcCalls) * 100) : 0
      return {
        triggered: a.dmcCalls >= 5 && rate < r.minConversionOnDmcPct,
        measured: rate,
        threshold: r.minConversionOnDmcPct,
        message: `Conversão sobre DMC em ${rate}% (mínimo: ${r.minConversionOnDmcPct}%).`,
      }
    },
  },
  {
    ruleNumber: 7,
    ruleId: "min_tma_seconds",
    title: "TMA muito curto (risco de desligamento precoce)",
    severity: "warning",
    evaluate: (a, r) => {
      const tma = a.connectedCalls > 0 ? Math.round(a.totalSpeakingSeconds / a.connectedCalls) : 0
      return {
        triggered: a.connectedCalls >= 5 && tma < r.minTmaSeconds,
        measured: tma,
        threshold: r.minTmaSeconds,
        message: `TMA médio de ${tma}s (mínimo: ${r.minTmaSeconds}s).`,
      }
    },
  },
  {
    ruleNumber: 8,
    ruleId: "max_tma_seconds",
    title: "TMA acima do teto",
    severity: "warning",
    evaluate: (a, r) => {
      const tma = a.connectedCalls > 0 ? Math.round(a.totalSpeakingSeconds / a.connectedCalls) : 0
      return {
        triggered: a.connectedCalls >= 5 && tma > r.maxTmaSeconds,
        measured: tma,
        threshold: r.maxTmaSeconds,
        message: `TMA médio de ${tma}s (teto: ${r.maxTmaSeconds}s).`,
      }
    },
  },
  {
    ruleNumber: 9,
    ruleId: "min_daily_hours",
    title: "Tempo falado abaixo da jornada esperada",
    severity: "warning",
    evaluate: (a, r, days) => {
      const hours = Number((a.totalSpeakingSeconds / 3600).toFixed(2))
      const minSpeakingHours = Number((r.minDailyHours * 0.25 * days).toFixed(2))
      return {
        triggered: hours < minSpeakingHours,
        measured: hours,
        threshold: minSpeakingHours,
        message: `${hours}h em chamada (mínimo esperado: ${minSpeakingHours}h).`,
      }
    },
  },
  {
    ruleNumber: 10,
    ruleId: "min_dmc_per_hour",
    title: "Ritmo de DMC por hora baixo",
    severity: "warning",
    evaluate: (a, r, days) => {
      const target = r.minDmcPerHour * Math.max(1, r.minDailyHours * 0.5) * days
      return {
        triggered: a.totalCalls >= 10 && a.dmcCalls < target,
        measured: a.dmcCalls,
        threshold: Math.round(target),
        message: `${a.dmcCalls} DMCs no período (meta: ${Math.round(target)}).`,
      }
    },
  },
  {
    ruleNumber: 11,
    ruleId: "live_work_break",
    title: "Operador atualmente em pausa",
    severity: "warning",
    evaluate: (a, r) => ({
      triggered: a.liveStatus?.state === "work_break",
      measured: 1,
      threshold: r.maxPauseMinutesPerDay,
      message: "Operador em pausa no painel ao vivo.",
    }),
  },
  {
    ruleNumber: 12,
    ruleId: "live_offline_with_seat",
    title: "Operador com ramal alocado e offline",
    severity: "warning",
    evaluate: (a, r) => ({
      triggered: a.liveStatus?.state === "offline" && a.totalCalls === 0,
      measured: 0,
      threshold: r.maxOfflineSharePct,
      message: "Ramal atribuído sem atividade registrada no período.",
    }),
  },
  {
    ruleNumber: 13,
    ruleId: "live_manual_mode_active",
    title: "Operador em modo manual",
    severity: "warning",
    evaluate: (a, r) => ({
      triggered: a.liveStatus?.state === "manual",
      measured: 1,
      threshold: r.maxManualSharePct,
      message: "Operador atualmente operando em modo manual.",
    }),
  },
  {
    ruleNumber: 14,
    ruleId: "live_acw_active",
    title: "Operador em pós-atendimento (TPA)",
    severity: "warning",
    evaluate: (a, r) => ({
      triggered: a.liveStatus?.state === "acw",
      measured: 1,
      threshold: r.maxAcwSecondsAvg,
      message: "Operador aguardando tabulação em pós-atendimento.",
    }),
  },
  {
    ruleNumber: 15,
    ruleId: "live_idle_check",
    title: "Operador ocioso sem chamada ativa",
    severity: "warning",
    evaluate: (a, r) => ({
      triggered: a.liveStatus?.state === "idle" && a.totalCalls === 0,
      measured: 0,
      threshold: r.maxIdleMinutesContinuous,
      message: "Operador disponível sem chamadas concluídas no período.",
    }),
  },
]

export class DialerRadarEvaluatorService implements IDialerRadarEvaluatorService {
  normalizeRules(raw?: Record<string, unknown> | null): DialerRadarRulesConfig {
    return {
      minDailyHours: readPositiveNumber(raw, "minDailyHours"),
      dailyConversionTarget: readPositiveNumber(raw, "dailyConversionTarget"),
      maxPauseMinutesPerDay: readPositiveNumber(raw, "maxPauseMinutesPerDay"),
      minTmaSeconds: readPositiveNumber(raw, "minTmaSeconds"),
      maxTmaSeconds: readPositiveNumber(raw, "maxTmaSeconds"),
      minConnectionRatePct: readPositiveNumber(raw, "minConnectionRatePct"),
      minDmcRatePct: readPositiveNumber(raw, "minDmcRatePct"),
      minConversionOnDmcPct: readPositiveNumber(raw, "minConversionOnDmcPct"),
      minDailyCalls: readPositiveNumber(raw, "minDailyCalls"),
      maxIdleMinutesContinuous: readPositiveNumber(raw, "maxIdleMinutesContinuous"),
      maxAcwSecondsAvg: readPositiveNumber(raw, "maxAcwSecondsAvg"),
      maxManualSharePct: readPositiveNumber(raw, "maxManualSharePct"),
      maxOfflineSharePct: readPositiveNumber(raw, "maxOfflineSharePct"),
      minDmcPerHour: readPositiveNumber(raw, "minDmcPerHour"),
      minConnectedCallsPerDay: readPositiveNumber(raw, "minConnectedCallsPerDay"),
    }
  }

  evaluate(
    agents: readonly DialerRadarAgentInput[],
    rules: DialerRadarRulesConfig,
    periodDays: number,
  ): DialerRadarAlert[] {
    const safeDays = Math.max(1, Math.floor(periodDays))
    const alerts: DialerRadarAlert[] = []

    for (const agent of agents) {
      for (const rule of RADAR_RULES) {
        const res = rule.evaluate(agent, rules, safeDays)
        if (res.triggered) {
          alerts.push({
            ruleId: rule.ruleId,
            ruleNumber: rule.ruleNumber,
            title: rule.title,
            severity: rule.severity,
            externalAgentId: agent.externalAgentId,
            profileId: agent.profileId,
            measuredValue: res.measured,
            thresholdValue: res.threshold,
            message: res.message,
          })
        }
      }
    }

    return alerts
  }
}

export const dialerRadarEvaluatorService = new DialerRadarEvaluatorService()
