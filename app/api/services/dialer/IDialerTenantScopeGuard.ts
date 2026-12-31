import type {
  DialerLicenseSeatRecord,
  DialerTeamConfigRecord,
} from "@/app/api/infra/data/repositories/dialer/IDialerRepository"

export interface DialerTenantScopeCheckResult {
  readonly allowed: boolean
  readonly reason?: string
}

export interface IDialerTenantScopeGuard {
  assertTeamEnabled(input: {
    readonly config: DialerTeamConfigRecord | null
    readonly hasFeatureAccess: boolean
    readonly env?: Readonly<Record<string, string | undefined>>
  }): DialerTenantScopeCheckResult
  assertCampaignAllowed(
    config: DialerTeamConfigRecord,
    campaignId: number,
  ): DialerTenantScopeCheckResult
  assertSeatBelongsToOperator(
    seat: DialerLicenseSeatRecord | null,
    teamId: string,
    profileId: string,
  ): DialerTenantScopeCheckResult
}
