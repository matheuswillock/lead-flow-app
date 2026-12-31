import type {
  DialerAgentState,
  DialerCallDirection,
  DialerProviderKey,
  DialerRateLimitTier,
  DialerWebhookEventName,
} from "./types"

export interface DialerProviderAccountCredentials {
  readonly providerKey: DialerProviderKey
  readonly subdomain: string
  readonly sipDomain: string
  readonly sipWssUrl: string | null
  readonly masterToken: string
}

export interface DialerTeamRuntimeCredentials {
  readonly providerKey: DialerProviderKey
  readonly subdomain: string
  readonly externalTeamId: number
  readonly supervisorToken: string
  readonly agentServiceToken: string
}

export interface DialerSipRegistrationConfig {
  readonly wssUrl: string
  readonly sipUri: string
  readonly telephonyId: string
  readonly extensionNumber: string
  readonly extensionPassword: string
  readonly registerExpiresSeconds: number
  readonly sessionTimers: boolean
  readonly noAnswerTimeoutSeconds: number
  readonly iceServers: Array<{ readonly urls: string | string[] }>
}

export interface DialerExternalUser {
  readonly externalAgentId: number
  readonly name: string
  readonly role: string
  readonly active: boolean
  readonly telephonyId: string | null
  readonly extensionNumber: string | null
  readonly extensionPassword: string | null
  readonly webExtensionEnabled: boolean
}

export interface DialerExternalTeam {
  readonly externalTeamId: number
  readonly name: string
  readonly agentIds?: number[]
}

export interface DialerCampaign {
  readonly id: number
  readonly name: string
  readonly allowsManual: boolean
  readonly exitManualMode: boolean
  readonly callMode: string | null
  readonly paused: boolean
  readonly isOnActiveTime: boolean
  readonly isPredictive: boolean
  readonly acwTimeout: number | null
}

export interface DialerCreateCampaignInput {
  readonly name: string
  readonly allowsManual: boolean
  readonly isPredictive: boolean
  readonly acwTimeout?: number | null
}

export interface DialerUpdateCampaignInput {
  readonly name?: string
  readonly allowsManual?: boolean
  readonly paused?: boolean
  readonly acwTimeout?: number | null
}

export interface DialerWebhookSubscription {
  readonly id: number
  readonly url: string
  readonly active: boolean
  readonly events: string[]
}

export interface DialerAgentLiveStatus {
  readonly externalAgentId: number
  readonly state: DialerAgentState
  readonly campaignId: number | null
  readonly callId: string | null
  readonly callSid: string | null
  readonly startedAt: string | null
  readonly rawStatus: string | number | null
}

export interface DialerRecordingResult {
  readonly url: string
  readonly expiresAt?: string | null
  readonly contentType?: string | null
}

export interface DialerMailingList {
  readonly id: number
  readonly name: string
  readonly totalContacts: number
  readonly remainingContacts: number
  readonly status: string | null
}

export interface DialerQualification {
  readonly id: number
  readonly name: string
  readonly isDmc: boolean
  readonly isConversion: boolean
  readonly active: boolean
  readonly color?: string | null
  readonly allowSchedule?: boolean
}

export interface DialerNormalizedWebhookEvent {
  readonly event: DialerWebhookEventName
  readonly externalCallSid: string
  readonly externalCallId: string | null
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
  readonly startedAt: string
  readonly endedAt: string | null
  readonly rawOccurredAt: string
}

export interface DialerAgentProxyRequest {
  readonly method: "GET" | "POST" | "PUT" | "DELETE"
  readonly path: string
  readonly body?: Record<string, unknown>
  readonly query?: Record<string, string | number | boolean>
}

export interface DialerAccountHealth {
  readonly ok: boolean
  readonly companyDomain: string | null
  readonly maxAgentsLogin: number | null
  readonly pabxEnabled: boolean | null
  readonly rateLimitLimit: number | null
  readonly rateLimitRemaining: number | null
}

export interface DialerBuildSipConfigInput {
  readonly sipDomain: string
  readonly sipWssUrl: string | null
  readonly telephonyId: string
  readonly extensionNumber: string
  readonly extensionPassword: string
}

export interface DialerWebhookUpsertInput {
  readonly id?: number
  readonly url: string
  readonly active: boolean
  readonly events: DialerWebhookEventName[]
}

export interface DialerExecuteAgentActionInput {
  readonly credentials: DialerTeamRuntimeCredentials
  readonly externalAgentId: number
  readonly request: DialerAgentProxyRequest
  readonly tier?: DialerRateLimitTier
}

export interface IDialerProvider {
  readonly providerKey: DialerProviderKey
  checkAccountHealth(account: DialerProviderAccountCredentials): Promise<DialerAccountHealth>
  listExternalUsers(account: DialerProviderAccountCredentials): Promise<DialerExternalUser[]>
  getExternalUser(
    account: DialerProviderAccountCredentials,
    externalAgentId: number,
  ): Promise<DialerExternalUser>
  setWebExtensionEnabled(
    account: DialerProviderAccountCredentials,
    externalAgentId: number,
    enabled: boolean,
  ): Promise<void>
  forceAgentLogout(
    account: DialerProviderAccountCredentials | DialerTeamRuntimeCredentials,
    externalAgentId: number,
  ): Promise<void>
  listTeams(account: DialerProviderAccountCredentials): Promise<DialerExternalTeam[]>
  createTeam(account: DialerProviderAccountCredentials, name: string): Promise<DialerExternalTeam>
  listCampaigns(
    credentials: DialerProviderAccountCredentials | DialerTeamRuntimeCredentials,
  ): Promise<DialerCampaign[]>
  createCampaign(
    credentials: DialerProviderAccountCredentials | DialerTeamRuntimeCredentials,
    input: DialerCreateCampaignInput,
  ): Promise<DialerCampaign>
  updateCampaign(
    credentials: DialerProviderAccountCredentials | DialerTeamRuntimeCredentials,
    campaignId: number,
    input: DialerUpdateCampaignInput,
  ): Promise<DialerCampaign>
  assignAgentToCampaign(
    account: DialerProviderAccountCredentials,
    campaignId: number,
    externalAgentId: number,
  ): Promise<void>
  removeAgentFromCampaign(
    account: DialerProviderAccountCredentials,
    campaignId: number,
    externalAgentId: number,
  ): Promise<void>
  listWebhooks(account: DialerProviderAccountCredentials): Promise<DialerWebhookSubscription[]>
  upsertWebhook(
    account: DialerProviderAccountCredentials,
    input: DialerWebhookUpsertInput,
  ): Promise<DialerWebhookSubscription>
  getAgentStatus(
    credentials: DialerTeamRuntimeCredentials,
    externalAgentId: number,
    tier?: DialerRateLimitTier,
  ): Promise<DialerAgentLiveStatus>
  listLiveAgents(credentials: DialerTeamRuntimeCredentials): Promise<DialerAgentLiveStatus[]>
  listLists(credentials: DialerTeamRuntimeCredentials): Promise<DialerMailingList[]>
  listQualifications(credentials: DialerTeamRuntimeCredentials): Promise<DialerQualification[]>
  executeAgentAction<T = unknown>(input: DialerExecuteAgentActionInput): Promise<T>
  getRecordingUrl(
    credentials: DialerTeamRuntimeCredentials,
    externalCallSid: string,
  ): Promise<DialerRecordingResult>
  buildSipRegistrationConfig(input: DialerBuildSipConfigInput): DialerSipRegistrationConfig
  normalizeWebhookPayload(rawPayload: unknown): DialerNormalizedWebhookEvent | null
}
