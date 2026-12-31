import type {
  DialerCallDirection,
  DialerLicenseSeatStatus,
  DialerProviderKey,
} from "@/lib/dialer-provider/types"

export interface DialerProviderAccountRecord {
  readonly id: string
  readonly providerKey: DialerProviderKey
  readonly accountLabel: string
  readonly subdomain: string
  readonly sipDomain: string
  readonly sipWssUrl: string | null
  readonly encryptedMasterToken: string
  readonly encryptionKeyId: string
  readonly webhookSecretHash: string | null
  readonly isActive: boolean
  readonly maxSeats: number
  readonly maxCampaigns: number
  readonly createdAt: Date
  readonly updatedAt: Date
}

export interface UpsertDialerProviderAccountData {
  readonly providerKey: DialerProviderKey
  readonly accountLabel: string
  readonly subdomain: string
  readonly sipDomain: string
  readonly sipWssUrl: string | null
  readonly encryptedMasterToken: string
  readonly encryptionKeyId: string
  readonly webhookSecretHash?: string | null
  readonly isActive?: boolean
  readonly maxSeats?: number
  readonly maxCampaigns?: number
}

export interface DialerLicenseSeatRecord {
  readonly id: string
  readonly providerAccountId: string
  readonly externalAgentId: number
  readonly telephonyId: string | null
  readonly extensionNumber: string | null
  readonly encryptedExtensionPassword: string | null
  readonly encryptionKeyId: string
  readonly status: DialerLicenseSeatStatus
  readonly assignedTeamId: string | null
  readonly assignedProfileId: string | null
  readonly assignedAt: Date | null
  readonly revokedAt: Date | null
  readonly createdAt: Date
  readonly updatedAt: Date
}

export interface UpsertExternalSeatData {
  readonly providerAccountId: string
  readonly externalAgentId: number
  readonly telephonyId: string | null
  readonly extensionNumber: string | null
  readonly encryptedExtensionPassword: string | null
  readonly encryptionKeyId: string
}

export interface DialerTeamConfigRecord {
  readonly id: string
  readonly teamId: string
  readonly providerAccountId: string
  readonly externalTeamId: number
  readonly encryptedSupervisorToken: string
  readonly encryptedAgentServiceToken: string
  readonly encryptionKeyId: string
  readonly externalCampaignIds: number[]
  readonly displayName: string | null
  readonly isEnabled: boolean
  readonly createdAt: Date
  readonly updatedAt: Date
}

export interface UpsertDialerTeamConfigData {
  readonly teamId: string
  readonly providerAccountId: string
  readonly externalTeamId: number
  readonly encryptedSupervisorToken: string
  readonly encryptedAgentServiceToken: string
  readonly encryptionKeyId: string
  readonly externalCampaignIds: number[]
  readonly displayName?: string | null
  readonly isEnabled?: boolean
}

export interface DialerBridgeTargetRow {
  readonly teamId: string
  readonly providerKey: string
  readonly subdomain: string
  readonly externalTeamId: number
  readonly externalCampaignIds: number[]
  readonly encryptedSupervisorToken: string
  readonly encryptedAgentServiceToken: string
  readonly encryptionKeyId: string
  readonly assignedSeats: Array<{
    readonly seatId: string
    readonly profileId: string
    readonly externalAgentId: number
  }>
}

export interface DialerCallLogRecord {
  readonly id: string
  readonly teamId: string
  readonly leadId: string | null
  readonly profileId: string | null
  readonly externalCallId: string | null
  readonly externalCallSid: string
  readonly externalCampaignId: number | null
  readonly externalAgentId: number | null
  readonly phone: string
  readonly direction: DialerCallDirection
  readonly status: string
  readonly qualificationId: number | null
  readonly qualificationName: string | null
  readonly isDmc: boolean
  readonly isConversion: boolean
  readonly speakingSeconds: number
  readonly startedAt: Date
  readonly endedAt: Date | null
  readonly leadActivityId: string | null
}

export interface UpsertDialerCallLogData {
  readonly teamId: string
  readonly leadId: string | null
  readonly profileId: string | null
  readonly externalCallId: string | null
  readonly externalCallSid: string
  readonly externalCampaignId: number | null
  readonly externalAgentId: number | null
  readonly phone: string
  readonly direction: DialerCallDirection
  readonly status: string
  readonly qualificationId: number | null
  readonly qualificationName: string | null
  readonly isDmc: boolean
  readonly isConversion: boolean
  readonly speakingSeconds: number
  readonly startedAt: Date
  readonly endedAt: Date | null
}

export interface DialerAuditLogData {
  readonly providerAccountId?: string | null
  readonly teamId?: string | null
  readonly actorProfileId?: string | null
  readonly targetProfileId?: string | null
  readonly seatId?: string | null
  readonly action: string
  readonly metadata?: Record<string, unknown> | null
}

export interface DialerSeatCounts {
  readonly AVAILABLE: number
  readonly ASSIGNED: number
  readonly SUSPENDED: number
  readonly REVOKED: number
  readonly total: number
}

export interface IDialerRepository {
  listProviderAccounts(): Promise<DialerProviderAccountRecord[]>
  findProviderAccountById(id: string): Promise<DialerProviderAccountRecord | null>
  findActiveProviderAccountByWebhookSecretHash(
    secretHash: string,
  ): Promise<DialerProviderAccountRecord | null>
  listActiveProviderAccounts(): Promise<DialerProviderAccountRecord[]>
  upsertProviderAccount(data: UpsertDialerProviderAccountData): Promise<DialerProviderAccountRecord>

  listSeats(filters?: {
    providerAccountId?: string
    teamId?: string
    status?: DialerLicenseSeatStatus
  }): Promise<DialerLicenseSeatRecord[]>
  findSeatById(id: string): Promise<DialerLicenseSeatRecord | null>
  findAssignedSeatByProfile(
    teamId: string,
    profileId: string,
  ): Promise<DialerLicenseSeatRecord | null>
  findFirstAvailableSeat(providerAccountId: string): Promise<DialerLicenseSeatRecord | null>
  findSeatByExternalAgentId(
    providerAccountId: string,
    externalAgentId: number,
  ): Promise<DialerLicenseSeatRecord | null>
  upsertExternalSeatFromSync(data: UpsertExternalSeatData): Promise<DialerLicenseSeatRecord>
  claimAvailableSeatAtomic(input: {
    readonly seatId: string
    readonly teamId: string
    readonly profileId: string
    readonly now: Date
  }): Promise<boolean>
  releaseOrRevokeSeat(input: {
    readonly seatId: string
    readonly nextStatus: "AVAILABLE" | "REVOKED"
    readonly now: Date
  }): Promise<DialerLicenseSeatRecord>
  countSeatsByStatus(providerAccountId?: string): Promise<DialerSeatCounts>

  listTeamConfigs(): Promise<DialerTeamConfigRecord[]>
  findTeamConfigByTeamId(teamId: string): Promise<DialerTeamConfigRecord | null>
  findTeamConfigByExternalCampaignId(
    providerAccountId: string,
    externalCampaignId: number,
  ): Promise<DialerTeamConfigRecord | null>
  upsertTeamConfig(data: UpsertDialerTeamConfigData): Promise<DialerTeamConfigRecord>
  setTeamConfigEnabled(teamId: string, isEnabled: boolean): Promise<DialerTeamConfigRecord>
  addCampaignIdToTeamConfig(teamId: string, campaignId: number): Promise<void>
  listBridgeTargets(): Promise<DialerBridgeTargetRow[]>

  teamExists(teamId: string): Promise<boolean>
  isProfileMemberOfTeam(teamId: string, profileId: string): Promise<boolean>

  upsertCallLogFromWebhook(data: UpsertDialerCallLogData): Promise<DialerCallLogRecord>
  findCallLogByIdForTeam(teamId: string, callLogId: string): Promise<DialerCallLogRecord | null>
  findLeadByIdInTeam(
    teamId: string,
    leadId: string,
  ): Promise<{ id: string; name: string; phone: string | null; phoneE164: string | null } | null>
  findLeadByNormalizedPhoneInTeam(teamId: string, digits: string): Promise<{ id: string } | null>
  findLeadDetailByNormalizedPhoneInTeam(
    teamId: string,
    digits: string,
  ): Promise<{
    id: string
    name: string
    email: string | null
    phone: string | null
    notes: string | null
    status: string | null
  } | null>
  upsertLeadFromDialer(input: {
    readonly teamId: string
    readonly managerId: string
    readonly profileId: string
    readonly leadId?: string | null
    readonly name: string
    readonly phone: string
    readonly email?: string | null
    readonly notes?: string | null
  }): Promise<{
    id: string
    name: string
    email: string | null
    phone: string | null
    notes: string | null
    status: string | null
  }>
  createCallLeadActivity(input: {
    readonly leadId: string
    readonly createdBy: string | null
    readonly outcome: string | null
    readonly durationMinutes: number
    readonly body: string
    readonly payload: Record<string, unknown>
  }): Promise<{ id: string }>
  attachLeadActivityToCallLog(callLogId: string, leadActivityId: string): Promise<void>
  markLeadAsScheduledFromDialer(
    teamId: string,
    leadId: string,
    profileId: string | null,
    meetingDate?: Date | null,
  ): Promise<void>

  createAuditLog(data: DialerAuditLogData): Promise<void>

  getTeamCallOverviewStats(
    teamId: string,
    from: Date,
    to: Date,
  ): Promise<{
    readonly totalCalls: number
    readonly connectedCalls: number
    readonly dmcCalls: number
    readonly conversionCalls: number
    readonly totalSpeakingSeconds: number
    readonly byQualification: Array<{ readonly name: string; readonly count: number }>
  }>

  listCallLogsForTeam(
    teamId: string,
    filters: {
      readonly from?: Date
      readonly to?: Date
      readonly search?: string
      readonly page: number
      readonly pageSize: number
    },
  ): Promise<{
    readonly items: DialerCallLogRecord[]
    readonly total: number
  }>

  listAgentMetricsFromCallLogs(
    teamId: string,
    from: Date,
    to: Date,
  ): Promise<
    Array<{
      readonly externalAgentId: number
      readonly profileId: string | null
      readonly totalCalls: number
      readonly connectedCalls: number
      readonly dmcCalls: number
      readonly conversionCalls: number
      readonly totalSpeakingSeconds: number
    }>
  >

  getRadarRuleSet(teamId: string): Promise<Record<string, unknown> | null>
  upsertRadarRuleSet(
    teamId: string,
    rulesJson: Record<string, unknown>,
    updatedByProfileId: string,
  ): Promise<Record<string, unknown>>

  listEnabledTeamConfigs(): Promise<DialerTeamConfigRecord[]>
  listCallLogsForTeamRange(
    teamId: string,
    from: Date,
    to: Date,
    options?: {
      readonly onlyConversions?: boolean
      readonly minSpeakingSeconds?: number
      readonly limit?: number | null
    },
  ): Promise<DialerCallLogRecord[]>
  upsertDailyAgentSnapshot(input: {
    readonly teamId: string
    readonly profileId: string | null
    readonly externalAgentId: number
    readonly snapshotDate: Date
    readonly loggedSeconds: number
    readonly speakingSeconds: number
    readonly idleSeconds: number
    readonly acwSeconds: number
    readonly breakSeconds: number
    readonly totalCalls: number
    readonly connectedCalls: number
    readonly dmcCount: number
    readonly conversionCount: number
  }): Promise<void>
  listDailySnapshotsForTeam(
    teamId: string,
    from: Date,
    to: Date,
  ): Promise<
    Array<{
      readonly id: string
      readonly teamId: string
      readonly profileId: string | null
      readonly externalAgentId: number
      readonly snapshotDate: Date
      readonly loggedSeconds: number
      readonly speakingSeconds: number
      readonly idleSeconds: number
      readonly acwSeconds: number
      readonly breakSeconds: number
      readonly totalCalls: number
      readonly connectedCalls: number
      readonly dmcCount: number
      readonly conversionCount: number
    }>
  >
  listProfileNamesByIds(profileIds: string[]): Promise<Record<string, string>>
}
