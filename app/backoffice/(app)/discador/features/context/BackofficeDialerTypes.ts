export interface BackofficeDialerAccountSummary {
  readonly id: string
  readonly providerKey: string
  readonly accountLabel: string
  readonly subdomain: string
  readonly isActive: boolean
  readonly maxSeats: number
  readonly maxCampaigns: number
}

export interface BackofficeDialerOverview {
  readonly accountsCount: number
  readonly activeAccountsCount: number
  readonly teamsCount: number
  readonly enabledTeamsCount: number
  readonly seatCounts: {
    readonly AVAILABLE: number
    readonly ASSIGNED: number
    readonly SUSPENDED: number
    readonly REVOKED: number
    readonly total: number
  }
  readonly webhookAlerts: ReadonlyArray<{
    readonly accountId: string
    readonly accountLabel: string
    readonly issue: string
  }>
}

export interface BackofficeDialerTeamConfigRow {
  readonly id: string
  readonly teamId: string
  readonly externalTeamId: number
  readonly externalCampaignIds: readonly number[]
  readonly displayName: string | null
  readonly isEnabled: boolean
}

export interface BackofficeDialerMatrixRow {
  readonly teamId: string
  readonly displayName: string
  readonly externalTeamId: number
  readonly isEnabled: boolean
  readonly assignedSeats: number
  readonly campaignsCount: number
  readonly totalCalls: number
  readonly connectedCalls: number
  readonly dmcCalls: number
  readonly conversionCalls: number
  readonly criticalAlerts: number
  readonly warningAlerts: number
  readonly verdict: "HEALTHY" | "ATTENTION" | "CRITICAL" | "DISABLED"
}

export interface BackofficeDialerState {
  readonly isLoading: boolean
  readonly isMutating: boolean
  readonly errorMessage: string | null
  readonly overview: BackofficeDialerOverview | null
  readonly accounts: readonly BackofficeDialerAccountSummary[]
  readonly teams: readonly BackofficeDialerTeamConfigRow[]
  readonly matrix: readonly BackofficeDialerMatrixRow[]
}

export interface BackofficeDialerActions {
  readonly refreshAll: () => Promise<void>
  readonly toggleTeam: (teamId: string, isEnabled: boolean) => Promise<void>
  readonly syncAccountPool: (accountId: string) => Promise<void>
}

export type BackofficeDialerContextValue = BackofficeDialerState & BackofficeDialerActions
