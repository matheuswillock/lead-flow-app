import type { DialerRadarRulesConfig } from "@/app/api/services/dialer/IDialerRadarEvaluatorService"
import type {
  DialerSgsLiveData,
  DialerSgsOverviewData,
  DialerSgsRadarData,
} from "../context/DialerAoVivoTypes"

export interface DialerSgsPeriodQuery {
  readonly from: string
  readonly to: string
}

export interface IDialerAoVivoService {
  getOverview(teamId: string, period: DialerSgsPeriodQuery): Promise<DialerSgsOverviewData>
  getLive(teamId: string): Promise<DialerSgsLiveData>
  getRadar(teamId: string, period: DialerSgsPeriodQuery): Promise<DialerSgsRadarData>
  updateRadarRules(
    teamId: string,
    rules: DialerRadarRulesConfig,
  ): Promise<DialerRadarRulesConfig>
}
