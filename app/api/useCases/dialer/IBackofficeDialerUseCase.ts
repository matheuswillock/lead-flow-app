import type { Output } from "@/lib/output"
import type { DialerLicenseSeatStatus } from "@/lib/dialer-provider/types"

export interface UpsertDialerAccountInput {
  readonly providerKey: string
  readonly accountLabel: string
  readonly subdomain: string
  readonly sipDomain: string
  readonly sipWssUrl?: string | null
  readonly masterToken: string
  readonly webhookSecret?: string | null
  readonly isActive?: boolean
  readonly maxSeats?: number
  readonly maxCampaigns?: number
  readonly actorProfileId: string
}

export interface UpsertDialerTeamConfigInput {
  readonly teamId: string
  readonly providerAccountId: string
  readonly externalTeamId: number
  readonly supervisorToken: string
  readonly agentServiceToken: string
  readonly externalCampaignIds: number[]
  readonly displayName?: string | null
  readonly isEnabled?: boolean
  readonly actorProfileId: string
}

export interface ToggleDialerTeamInput {
  readonly teamId: string
  readonly isEnabled: boolean
  readonly actorProfileId: string
}

export interface AssignDialerSeatInput {
  readonly seatId: string
  readonly teamId: string
  readonly profileId: string
  readonly actorProfileId: string
}

export interface RevokeDialerSeatInput {
  readonly seatId: string
  readonly actorProfileId: string
  readonly returnToPool?: boolean
  readonly reason?: string
}

export interface IBackofficeDialerUseCase {
  getOverview(): Promise<Output>
  listProviderAccounts(): Promise<Output>
  upsertProviderAccount(input: UpsertDialerAccountInput): Promise<Output>
  syncPoolFromProvider(accountId: string, actorProfileId: string): Promise<Output>
  listTeamConfigs(): Promise<Output>
  upsertTeamConfig(input: UpsertDialerTeamConfigInput): Promise<Output>
  toggleTeamDialer(input: ToggleDialerTeamInput): Promise<Output>
  listSeats(filters?: {
    providerAccountId?: string
    teamId?: string
    status?: DialerLicenseSeatStatus
  }): Promise<Output>
  assignSeat(input: AssignDialerSeatInput): Promise<Output>
  revokeSeat(input: RevokeDialerSeatInput): Promise<Output>
  getCrossTeamMatrix(): Promise<Output>
}
