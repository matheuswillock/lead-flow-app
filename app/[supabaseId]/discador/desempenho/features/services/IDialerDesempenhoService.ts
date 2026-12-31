import type { DialerSgsPeriodQuery } from "../../../ao-vivo/features/services/IDialerAoVivoService"
import type { DialerSgsRecordingAccess } from "../../../operacao/features/context/DialerOperacaoTypes"
import type {
  DialerAgentCallRow,
  DialerExecutiveData,
  DialerRankingRow,
} from "../context/DialerDesempenhoTypes"

export interface IDialerDesempenhoService {
  getRanking(teamId: string, period: DialerSgsPeriodQuery): Promise<readonly DialerRankingRow[]>
  getExecutive(teamId: string, period: DialerSgsPeriodQuery): Promise<DialerExecutiveData>
  getMeetings(teamId: string, period: DialerSgsPeriodQuery): Promise<readonly DialerAgentCallRow[]>
  getMonitoring(teamId: string, period: DialerSgsPeriodQuery): Promise<readonly DialerAgentCallRow[]>
  getRecordingAccess(teamId: string, callLogId: string): Promise<DialerSgsRecordingAccess>
}
