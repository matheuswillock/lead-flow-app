import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { Output } from "@/lib/output"
import type { DialerSgsPeriodInput } from "./IDialerSgsUseCase"

export interface IDialerSgsAnalyticsUseCase {
  getRanking(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output>
  getExecutive(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output>
  getMeetings(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output>
  getMonitoring(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output>
  listMailingLists(access: TeamAccess): Promise<Output>
  listQualifications(access: TeamAccess): Promise<Output>
  listAgentsReport(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output>
  getLoginReport(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output>
  syncDailySnapshots(referenceDate?: Date): Promise<Output>
}
