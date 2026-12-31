import type {
  BackofficeDialerAccountSummary,
  BackofficeDialerMatrixRow,
  BackofficeDialerOverview,
  BackofficeDialerTeamConfigRow,
} from "../context/BackofficeDialerTypes"

export interface IBackofficeDialerService {
  getOverview(): Promise<BackofficeDialerOverview>
  listAccounts(): Promise<readonly BackofficeDialerAccountSummary[]>
  listTeams(): Promise<readonly BackofficeDialerTeamConfigRow[]>
  getMatrix(): Promise<readonly BackofficeDialerMatrixRow[]>
  toggleTeam(teamId: string, isEnabled: boolean): Promise<void>
  syncPool(accountId: string): Promise<void>
}
