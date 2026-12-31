import type {
  DialerAccountHealth,
  DialerAgentLiveStatus,
  DialerBuildSipConfigInput,
  DialerCampaign,
  DialerCreateCampaignInput,
  DialerExecuteAgentActionInput,
  DialerExternalTeam,
  DialerExternalUser,
  DialerMailingList,
  DialerNormalizedWebhookEvent,
  DialerProviderAccountCredentials,
  DialerQualification,
  DialerRecordingResult,
  DialerSipRegistrationConfig,
  DialerTeamRuntimeCredentials,
  DialerUpdateCampaignInput,
  DialerWebhookSubscription,
  DialerWebhookUpsertInput,
  IDialerProvider,
} from "@/lib/dialer-provider/contracts"
import {
  DialerProviderError,
  sanitizeDialerErrorMessage,
} from "@/lib/dialer-provider/error-sanitizer"
import type { DialerRateLimitGate } from "@/lib/dialer-provider/rate-limit-gate"
import type {
  DialerAgentState,
  DialerCallDirection,
  DialerRateLimitTier,
  DialerWebhookEventName,
} from "@/lib/dialer-provider/types"

export const DEFAULT_THREECPLUS_SIP_WSS_URL = "wss://vox-socket.3c.plus:4443"
const MAX_RETRY_ATTEMPTS = 2
const REQUEST_TIMEOUT_MS = 12_000

export type DialerFetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>

export interface ThreeCPlusDialerProviderDeps {
  readonly fetchImpl?: DialerFetchLike
  readonly rateLimitGate?: DialerRateLimitGate
  readonly sleepFn?: (ms: number) => Promise<void>
}

type ProviderCredentials = DialerProviderAccountCredentials | DialerTeamRuntimeCredentials

function isAccountCredentials(
  credentials: ProviderCredentials,
): credentials is DialerProviderAccountCredentials {
  return "masterToken" in credentials
}

function buildApiBaseUrl(subdomain: string): string {
  const cleanSubdomain = subdomain.trim().replace(/^https?:\/\//i, "").replace(/\.3c\.plus.*$/i, "")
  if (!cleanSubdomain || !/^[a-z0-9-]+$/i.test(cleanSubdomain)) {
    throw new DialerProviderError({
      status: 400,
      code: "DIALER_INVALID_SUBDOMAIN",
      publicMessage: "Configuração de endereço da discadora inválida.",
    })
  }
  return `https://${cleanSubdomain}.3c.plus/api/v1`
}

function parseIntHeader(value: string | null): number | null {
  if (!value) return null
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : null
}

function parseCsvOrArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean)
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function parseNumberOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function parseStringOrNull(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value)
  }
  return null
}

function mapAgentStatusToNeutralState(rawStatus: string | number | null): DialerAgentState {
  if (rawStatus === null) return "offline"
  const normalized = String(rawStatus).toLowerCase()
  if (normalized === "1" || normalized.includes("idle") || normalized.includes("available")) {
    return "idle"
  }
  if (
    normalized === "2" ||
    normalized === "3" ||
    normalized.includes("call") ||
    normalized.includes("speaking") ||
    normalized.includes("talking")
  ) {
    return "on_call"
  }
  if (normalized === "4" || normalized.includes("acw") || normalized.includes("tpa")) {
    return "acw"
  }
  if (normalized === "5" || normalized.includes("break") || normalized.includes("interval")) {
    return "work_break"
  }
  if (normalized === "6" || normalized.includes("manual")) {
    return "manual"
  }
  if (normalized.includes("connect")) {
    return "connecting"
  }
  return "offline"
}

function mapCallDirection(rawMode: unknown): DialerCallDirection {
  const normalized = String(rawMode ?? "").toLowerCase()
  if (normalized.includes("manual")) return "MANUAL"
  if (normalized.includes("inbound") || normalized.includes("recept")) return "INBOUND"
  return "OUTBOUND"
}

function mapExternalUser(raw: Record<string, unknown>): DialerExternalUser {
  const ext = asRecord(raw.extension)
  const settings = asRecord(raw.settings)
  const roleObj = asRecord(raw.role)
  const role = parseStringOrNull(roleObj.name) ?? parseStringOrNull(raw.role) ?? "agent"
  const rawExtensionPassword = parseStringOrNull(raw.extension_password)
  const isMasked = rawExtensionPassword !== null && /^\*+$/.test(rawExtensionPassword)

  return {
    externalAgentId: Number(raw.id ?? 0),
    name: parseStringOrNull(raw.name) ?? "",
    role,
    active: raw.active === true || raw.active === 1,
    telephonyId: parseStringOrNull(raw.telephony_id),
    extensionNumber: parseStringOrNull(ext.extension_number),
    extensionPassword: isMasked ? null : rawExtensionPassword,
    webExtensionEnabled: settings.web_extension === true || settings.web_extension === 1,
  }
}

function mapCampaign(raw: Record<string, unknown>): DialerCampaign {
  return {
    id: Number(raw.id ?? 0),
    name: parseStringOrNull(raw.name) ?? "",
    allowsManual: raw.allows_manual === true || raw.allows_manual === 1,
    exitManualMode: raw.exit_manual_mode === true || raw.exit_manual_mode === 1,
    callMode: parseStringOrNull(raw.call_mode),
    paused: raw.paused === true || raw.paused === 1,
    isOnActiveTime: raw.is_on_active_time === true || raw.is_on_active_time === 1,
    isPredictive: raw.is_predictive === true || raw.is_predictive === 1,
    acwTimeout: parseNumberOrNull(raw.acw_timeout),
  }
}

function mapWebhook(raw: Record<string, unknown>): DialerWebhookSubscription {
  return {
    id: Number(raw.id ?? 0),
    url: parseStringOrNull(raw.url) ?? "",
    active: raw.active === true || raw.active === 1,
    events: parseCsvOrArray(raw.events),
  }
}

function normalizeWebhookEventData(
  eventName: DialerWebhookEventName,
  rawEventData: Record<string, unknown>,
): DialerNormalizedWebhookEvent | null {
  const payload =
    eventName === "call-history-was-created"
      ? asRecord(rawEventData.callHistory ?? rawEventData.call_history ?? rawEventData)
      : asRecord(rawEventData.call ?? rawEventData)

  const externalCallSid =
    parseStringOrNull(payload.sid) ??
    parseStringOrNull(payload._id) ??
    parseStringOrNull(payload.call_sid) ??
    parseStringOrNull(payload.id)

  if (!externalCallSid) {
    return null
  }

  const campaign = asRecord(payload.campaign)
  const agent = asRecord(payload.agent)
  const qualification = asRecord(payload.qualification)
  const phone =
    parseStringOrNull(payload.phone) ??
    parseStringOrNull(payload.number) ??
    parseStringOrNull(payload.to) ??
    ""

  const startedAtRaw =
    parseStringOrNull(payload.call_date) ??
    parseStringOrNull(payload.started_at) ??
    parseStringOrNull(payload.created_at) ??
    new Date().toISOString()

  const endedAtRaw =
    parseStringOrNull(payload.ended_at) ??
    parseStringOrNull(payload.finished_at) ??
    (eventName === "call-history-was-created" ? new Date().toISOString() : null)

  return {
    event: eventName,
    externalCallSid,
    externalCallId: parseStringOrNull(payload.id) ?? parseStringOrNull(payload._id),
    externalCampaignId:
      parseNumberOrNull(payload.campaign_id) ?? parseNumberOrNull(campaign.id),
    externalAgentId: parseNumberOrNull(payload.agent_id) ?? parseNumberOrNull(agent.id),
    phone,
    direction: mapCallDirection(payload.call_mode ?? payload.direction ?? payload.type),
    status: parseStringOrNull(payload.status) ?? eventName,
    qualificationId:
      parseNumberOrNull(payload.qualification_id) ?? parseNumberOrNull(qualification.id),
    qualificationName:
      parseStringOrNull(payload.qualification_name) ?? parseStringOrNull(qualification.name),
    isDmc:
      payload.is_dmc === true ||
      payload.dmc === true ||
      qualification.dmc === true ||
      qualification.dmc === 1,
    isConversion:
      payload.is_conversion === true ||
      payload.conversion === true ||
      qualification.conversion === true ||
      qualification.conversion === 1,
    speakingSeconds: Math.max(
      0,
      Math.floor(
        parseNumberOrNull(payload.speaking_time) ??
          parseNumberOrNull(payload.speaking_seconds) ??
          parseNumberOrNull(payload.billsec) ??
          0,
      ),
    ),
    startedAt: startedAtRaw,
    endedAt: endedAtRaw,
    rawOccurredAt: startedAtRaw,
  }
}

export class ThreeCPlusDialerProvider implements IDialerProvider {
  public readonly providerKey = "threecplus"
  private readonly fetchImpl: DialerFetchLike
  private readonly rateLimitGate?: DialerRateLimitGate
  private readonly sleepFn: (ms: number) => Promise<void>

  constructor(deps: ThreeCPlusDialerProviderDeps = {}) {
    this.fetchImpl = deps.fetchImpl ?? fetch
    this.rateLimitGate = deps.rateLimitGate
    this.sleepFn = deps.sleepFn ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  }

  async checkAccountHealth(
    account: DialerProviderAccountCredentials,
  ): Promise<DialerAccountHealth> {
    const response = await this.requestWithHeaders({
      scopeKey: account.subdomain,
      baseUrl: buildApiBaseUrl(account.subdomain),
      token: account.masterToken,
      method: "GET",
      path: "/me",
      tier: "SGS_ANALYTICAL",
    })

    const data = asRecord(asRecord(response.body).data)
    const company = asRecord(data.company)
    return {
      ok: true,
      companyDomain: parseStringOrNull(company.domain),
      maxAgentsLogin: parseNumberOrNull(company.max_agents_login),
      pabxEnabled:
        typeof company.pabx === "boolean" ? company.pabx : company.pabx === 1 ? true : null,
      rateLimitLimit: response.rateLimitLimit,
      rateLimitRemaining: response.rateLimitRemaining,
    }
  }

  async listExternalUsers(
    account: DialerProviderAccountCredentials,
  ): Promise<DialerExternalUser[]> {
    const users: DialerExternalUser[] = []
    let page = 1
    let hasNext = true

    while (hasNext && page <= 20) {
      const response = await this.requestJson({
        scopeKey: account.subdomain,
        baseUrl: buildApiBaseUrl(account.subdomain),
        token: account.masterToken,
        method: "GET",
        path: "/users",
        query: { page, per_page: 100 },
        tier: "SGS_ANALYTICAL",
      })
      const envelope = asRecord(response)
      const rows = Array.isArray(envelope.data) ? envelope.data : []
      for (const row of rows) {
        users.push(mapExternalUser(asRecord(row)))
      }
      const nextLink = asRecord(asRecord(asRecord(envelope.meta).pagination).links).next
      hasNext = Boolean(nextLink) && rows.length > 0
      page += 1
    }

    return users
  }

  async getExternalUser(
    account: DialerProviderAccountCredentials,
    externalAgentId: number,
  ): Promise<DialerExternalUser> {
    const response = await this.requestJson({
      scopeKey: account.subdomain,
      baseUrl: buildApiBaseUrl(account.subdomain),
      token: account.masterToken,
      method: "GET",
      path: `/users/${externalAgentId}`,
      tier: "SGS_ANALYTICAL",
    })
    return mapExternalUser(asRecord(asRecord(response).data))
  }

  async setWebExtensionEnabled(
    account: DialerProviderAccountCredentials,
    externalAgentId: number,
    enabled: boolean,
  ): Promise<void> {
    await this.requestJson({
      scopeKey: account.subdomain,
      baseUrl: buildApiBaseUrl(account.subdomain),
      token: account.masterToken,
      method: "PUT",
      path: `/users/${externalAgentId}/enable/web_extension`,
      body: { web_extension: enabled },
      tier: "OPERATOR_CRITICAL",
    })
  }

  async forceAgentLogout(
    credentials: ProviderCredentials,
    externalAgentId: number,
  ): Promise<void> {
    const token = isAccountCredentials(credentials)
      ? credentials.masterToken
      : credentials.supervisorToken

    await this.requestJson({
      scopeKey: credentials.subdomain,
      baseUrl: buildApiBaseUrl(credentials.subdomain),
      token,
      method: "POST",
      path: `/agents/${externalAgentId}/logout`,
      tier: "OPERATOR_CRITICAL",
    })
  }

  async listTeams(account: DialerProviderAccountCredentials): Promise<DialerExternalTeam[]> {
    const response = await this.requestJson({
      scopeKey: account.subdomain,
      baseUrl: buildApiBaseUrl(account.subdomain),
      token: account.masterToken,
      method: "GET",
      path: "/teams",
      query: { per_page: 100 },
      tier: "SGS_ANALYTICAL",
    })
    const rows = Array.isArray(asRecord(response).data)
      ? (asRecord(response).data as unknown[])
      : []
    return rows.map((row) => {
      const record = asRecord(row)
      const agents = Array.isArray(record.agents) ? record.agents : undefined
      return {
        externalTeamId: Number(record.id ?? 0),
        name: parseStringOrNull(record.name) ?? "",
        agentIds: agents
          ?.map((agent) => parseNumberOrNull(asRecord(agent).id ?? agent))
          .filter((id): id is number => id !== null),
      }
    })
  }

  async createTeam(
    account: DialerProviderAccountCredentials,
    name: string,
  ): Promise<DialerExternalTeam> {
    const response = await this.requestJson({
      scopeKey: account.subdomain,
      baseUrl: buildApiBaseUrl(account.subdomain),
      token: account.masterToken,
      method: "POST",
      path: "/teams",
      body: { name },
      tier: "OPERATOR_CRITICAL",
    })
    const record = asRecord(asRecord(response).data)
    return {
      externalTeamId: Number(record.id ?? 0),
      name: parseStringOrNull(record.name) ?? name,
    }
  }

  async listCampaigns(credentials: ProviderCredentials): Promise<DialerCampaign[]> {
    const token = isAccountCredentials(credentials)
      ? credentials.masterToken
      : credentials.supervisorToken
    const response = await this.requestJson({
      scopeKey: credentials.subdomain,
      baseUrl: buildApiBaseUrl(credentials.subdomain),
      token,
      method: "GET",
      path: "/campaigns",
      query: { per_page: 100 },
      tier: "SGS_ANALYTICAL",
    })
    const rows = Array.isArray(asRecord(response).data)
      ? (asRecord(response).data as unknown[])
      : []
    return rows.map((row) => mapCampaign(asRecord(row)))
  }

  async createCampaign(
    credentials: ProviderCredentials,
    input: DialerCreateCampaignInput,
  ): Promise<DialerCampaign> {
    const token = isAccountCredentials(credentials)
      ? credentials.masterToken
      : credentials.supervisorToken
    const response = await this.requestJson({
      scopeKey: credentials.subdomain,
      baseUrl: buildApiBaseUrl(credentials.subdomain),
      token,
      method: "POST",
      path: "/campaigns",
      body: {
        name: input.name,
        allows_manual: input.allowsManual,
        call_mode: input.isPredictive ? "predictive" : "manual",
        ...(input.acwTimeout !== undefined && input.acwTimeout !== null
          ? { acw_timeout: input.acwTimeout }
          : {}),
      },
      tier: "OPERATOR_CRITICAL",
    })
    return mapCampaign(asRecord(asRecord(response).data ?? response))
  }

  async updateCampaign(
    credentials: ProviderCredentials,
    campaignId: number,
    input: DialerUpdateCampaignInput,
  ): Promise<DialerCampaign> {
    const token = isAccountCredentials(credentials)
      ? credentials.masterToken
      : credentials.supervisorToken
    let latestRecord: Record<string, unknown> = {}

    if (
      input.name !== undefined ||
      input.allowsManual !== undefined ||
      input.acwTimeout !== undefined
    ) {
      const response = await this.requestJson({
        scopeKey: credentials.subdomain,
        baseUrl: buildApiBaseUrl(credentials.subdomain),
        token,
        method: "PUT",
        path: `/campaigns/${campaignId}`,
        body: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.allowsManual !== undefined ? { allows_manual: input.allowsManual } : {}),
          ...(input.acwTimeout !== undefined ? { acw_timeout: input.acwTimeout } : {}),
        },
        tier: "OPERATOR_CRITICAL",
      })
      latestRecord = asRecord(asRecord(response).data ?? response)
    }

    if (input.paused !== undefined) {
      const actionPath = input.paused
        ? `/campaigns/${campaignId}/pause`
        : `/campaigns/${campaignId}/play`
      const pauseResponse = await this.requestJson({
        scopeKey: credentials.subdomain,
        baseUrl: buildApiBaseUrl(credentials.subdomain),
        token,
        method: "POST",
        path: actionPath,
        tier: "OPERATOR_CRITICAL",
      })
      latestRecord = asRecord(asRecord(pauseResponse).data ?? pauseResponse)
    }

    return mapCampaign({ id: campaignId, ...latestRecord })
  }

  async assignAgentToCampaign(
    account: DialerProviderAccountCredentials,
    campaignId: number,
    externalAgentId: number,
  ): Promise<void> {
    await this.requestJson({
      scopeKey: account.subdomain,
      baseUrl: buildApiBaseUrl(account.subdomain),
      token: account.masterToken,
      method: "POST",
      path: `/campaigns/${campaignId}/agents`,
      body: { agents: [externalAgentId] },
      tier: "OPERATOR_CRITICAL",
    })
  }

  async removeAgentFromCampaign(
    account: DialerProviderAccountCredentials,
    campaignId: number,
    externalAgentId: number,
  ): Promise<void> {
    await this.requestJson({
      scopeKey: account.subdomain,
      baseUrl: buildApiBaseUrl(account.subdomain),
      token: account.masterToken,
      method: "DELETE",
      path: `/campaigns/${campaignId}/agents`,
      body: { agents: [externalAgentId] },
      tier: "OPERATOR_CRITICAL",
    })
  }

  async listWebhooks(
    account: DialerProviderAccountCredentials,
  ): Promise<DialerWebhookSubscription[]> {
    const response = await this.requestJson({
      scopeKey: account.subdomain,
      baseUrl: buildApiBaseUrl(account.subdomain),
      token: account.masterToken,
      method: "GET",
      path: "/webhook_events",
      tier: "SGS_ANALYTICAL",
    })
    const rows = Array.isArray(asRecord(response).data)
      ? (asRecord(response).data as unknown[])
      : []
    return rows.map((row) => mapWebhook(asRecord(row)))
  }

  async upsertWebhook(
    account: DialerProviderAccountCredentials,
    input: DialerWebhookUpsertInput,
  ): Promise<DialerWebhookSubscription> {
    const method = input.id ? "PUT" : "POST"
    const path = input.id ? `/webhook_events/${input.id}` : "/webhook_events"
    const response = await this.requestJson({
      scopeKey: account.subdomain,
      baseUrl: buildApiBaseUrl(account.subdomain),
      token: account.masterToken,
      method,
      path,
      body: {
        url: input.url,
        active: input.active,
        events: input.events,
      },
      tier: "OPERATOR_CRITICAL",
    })
    return mapWebhook(asRecord(asRecord(response).data))
  }

  async getAgentStatus(
    credentials: DialerTeamRuntimeCredentials,
    externalAgentId: number,
    tier: DialerRateLimitTier = "OPERATOR_CRITICAL",
  ): Promise<DialerAgentLiveStatus> {
    const response = await this.requestJson({
      scopeKey: credentials.subdomain,
      baseUrl: buildApiBaseUrl(credentials.subdomain),
      token: credentials.agentServiceToken,
      agentId: externalAgentId,
      method: "GET",
      path: "/agent/status",
      tier,
    })
    const data = asRecord(asRecord(response).data ?? response)
    const call = asRecord(data.call)
    const rawStatus =
      (data.status as string | number | undefined) ??
      (data.agent_status as string | number | undefined) ??
      null

    return {
      externalAgentId,
      state: mapAgentStatusToNeutralState(rawStatus),
      campaignId: parseNumberOrNull(data.campaign_id ?? asRecord(data.campaign).id),
      callId: parseStringOrNull(call.id ?? data.call_id),
      callSid: parseStringOrNull(call.sid ?? data.call_sid),
      startedAt: parseStringOrNull(call.started_at ?? data.started_at),
      rawStatus,
    }
  }

  async listLiveAgents(
    credentials: DialerTeamRuntimeCredentials,
  ): Promise<DialerAgentLiveStatus[]> {
    const response = await this.requestJson({
      scopeKey: credentials.subdomain,
      baseUrl: buildApiBaseUrl(credentials.subdomain),
      token: credentials.supervisorToken,
      method: "GET",
      path: "/agents/status",
      tier: "SGS_ANALYTICAL",
    })
    const rows = Array.isArray(asRecord(response).data)
      ? (asRecord(response).data as unknown[])
      : Array.isArray(response)
        ? (response as unknown[])
        : []

    return rows.map((entry) => {
      const data = asRecord(entry)
      const call = asRecord(data.call)
      const agent = asRecord(data.agent)
      const rawStatus =
        (data.status as string | number | undefined) ??
        (data.agent_status as string | number | undefined) ??
        null
      const externalAgentId =
        parseNumberOrNull(data.agent_id ?? data.id ?? agent.id) ?? 0

      return {
        externalAgentId,
        state: mapAgentStatusToNeutralState(rawStatus),
        campaignId: parseNumberOrNull(data.campaign_id ?? asRecord(data.campaign).id),
        callId: parseStringOrNull(call.id ?? data.call_id),
        callSid: parseStringOrNull(call.sid ?? data.call_sid),
        startedAt: parseStringOrNull(call.started_at ?? data.started_at),
        rawStatus,
      }
    })
  }

  async listLists(credentials: DialerTeamRuntimeCredentials): Promise<DialerMailingList[]> {
    const response = await this.requestJson({
      scopeKey: credentials.subdomain,
      baseUrl: buildApiBaseUrl(credentials.subdomain),
      token: credentials.supervisorToken,
      method: "GET",
      path: "/lists",
      query: { page: 1, per_page: 100 },
      tier: "SGS_ANALYTICAL",
    })
    const rows = Array.isArray(asRecord(response).data)
      ? (asRecord(response).data as unknown[])
      : Array.isArray(response)
        ? (response as unknown[])
        : []

    return rows.map((entry) => {
      const data = asRecord(entry)
      return {
        id: parseNumberOrNull(data.id) ?? 0,
        name: parseStringOrNull(data.name) ?? "Lista sem nome",
        totalContacts: parseNumberOrNull(data.total_contacts ?? data.contacts_count) ?? 0,
        remainingContacts: parseNumberOrNull(data.remaining_contacts ?? data.available_contacts) ?? 0,
        status: parseStringOrNull(data.status),
      }
    })
  }

  async listQualifications(
    credentials: DialerTeamRuntimeCredentials,
  ): Promise<DialerQualification[]> {
    const collected: DialerQualification[] = []
    for (let page = 1; page <= 5; page += 1) {
      const response = await this.requestJson({
        scopeKey: credentials.subdomain,
        baseUrl: buildApiBaseUrl(credentials.subdomain),
        token: credentials.supervisorToken,
        method: "GET",
        path: "/qualifications",
        query: { page, per_page: 100 },
        tier: "SGS_ANALYTICAL",
      })
      const record = asRecord(response)
      const rows = Array.isArray(record.data)
        ? (record.data as unknown[])
        : Array.isArray(response)
          ? (response as unknown[])
          : []

      for (const entry of rows) {
        const data = asRecord(entry)
        collected.push({
          id: parseNumberOrNull(data.id) ?? 0,
          name: parseStringOrNull(data.name) ?? "Qualificação",
          isDmc: Boolean(data.dmc ?? data.is_dmc),
          isConversion: Boolean(data.conversion ?? data.is_conversion),
          active: data.active === undefined ? true : Boolean(data.active),
          color: parseStringOrNull(data.color),
          allowSchedule:
            data.allow_schedule !== undefined ? Boolean(data.allow_schedule) : undefined,
        })
      }

      const meta = asRecord(asRecord(record.meta).pagination)
      const totalPages = parseNumberOrNull(meta.total_pages) ?? 1
      if (rows.length < 100 || page >= totalPages) {
        break
      }
    }
    return collected
  }

  async executeAgentAction<T = unknown>(input: DialerExecuteAgentActionInput): Promise<T> {
    const normalizedPath = input.request.path.startsWith("/")
      ? input.request.path
      : `/${input.request.path}`
    const response = await this.requestJson({
      scopeKey: input.credentials.subdomain,
      baseUrl: buildApiBaseUrl(input.credentials.subdomain),
      token: input.credentials.agentServiceToken,
      agentId: input.externalAgentId,
      method: input.request.method,
      path: normalizedPath,
      body: input.request.body,
      query: input.request.query,
      tier: input.tier ?? "OPERATOR_CRITICAL",
    })
    return response as T
  }

  async getRecordingUrl(
    credentials: DialerTeamRuntimeCredentials,
    externalCallSid: string,
  ): Promise<DialerRecordingResult> {
    const response = await this.requestJson({
      scopeKey: credentials.subdomain,
      baseUrl: buildApiBaseUrl(credentials.subdomain),
      token: credentials.supervisorToken,
      method: "GET",
      path: `/calls/${encodeURIComponent(externalCallSid)}/recording-url`,
      query: { type: "recording" },
      tier: "SGS_ANALYTICAL",
    })
    const data = asRecord(asRecord(response).data ?? response)
    const url = parseStringOrNull(data.url)
    if (!url) {
      throw new DialerProviderError({
        status: 404,
        code: "DIALER_RECORDING_NOT_FOUND",
        publicMessage: "Gravação não encontrada na discadora.",
      })
    }
    return {
      url,
      expiresAt: parseStringOrNull(data.expires_at),
      contentType: parseStringOrNull(data.content_type) ?? "audio/mpeg",
    }
  }

  buildSipRegistrationConfig(input: DialerBuildSipConfigInput): DialerSipRegistrationConfig {
    const normalizedDomain = input.sipDomain.trim().replace(/^sip:/i, "")
    return {
      wssUrl: input.sipWssUrl?.trim() || DEFAULT_THREECPLUS_SIP_WSS_URL,
      sipUri: `sip:${input.telephonyId.trim()}@${normalizedDomain}`,
      telephonyId: input.telephonyId.trim(),
      extensionNumber: input.extensionNumber.trim(),
      extensionPassword: input.extensionPassword,
      registerExpiresSeconds: 30,
      sessionTimers: false,
      noAnswerTimeoutSeconds: 60,
      iceServers: [],
    }
  }

  normalizeWebhookPayload(rawPayload: unknown): DialerNormalizedWebhookEvent | null {
    const envelope = asRecord(rawPayload)
    const supported: DialerWebhookEventName[] = [
      "call-was-connected",
      "call-history-was-created",
    ]

    for (const eventName of supported) {
      if (eventName in envelope) {
        return normalizeWebhookEventData(eventName, asRecord(envelope[eventName]))
      }
    }

    return null
  }

  private async requestJson(params: {
    scopeKey: string
    baseUrl: string
    token: string
    agentId?: number
    method: "GET" | "POST" | "PUT" | "DELETE"
    path: string
    body?: Record<string, unknown>
    query?: Record<string, string | number | boolean>
    tier: DialerRateLimitTier
  }): Promise<unknown> {
    const res = await this.requestWithHeaders(params)
    return res.body
  }

  private async requestWithHeaders(params: {
    scopeKey: string
    baseUrl: string
    token: string
    agentId?: number
    method: "GET" | "POST" | "PUT" | "DELETE"
    path: string
    body?: Record<string, unknown>
    query?: Record<string, string | number | boolean>
    tier: DialerRateLimitTier
  }): Promise<{
    body: unknown
    rateLimitLimit: number | null
    rateLimitRemaining: number | null
  }> {
    const url = new URL(`${params.baseUrl}${params.path}`)
    if (params.query) {
      for (const [key, value] of Object.entries(params.query)) {
        url.searchParams.set(key, String(value))
      }
    }

    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${params.token}`,
    }
    if (typeof params.agentId === "number" && params.agentId > 0) {
      headers["X-Agent-Id"] = String(params.agentId)
    }
    if (params.body) {
      headers["Content-Type"] = "application/json"
    }

    const canRetryAmbiguous = params.method === "GET"
    let attempt = 0
    while (true) {
      attempt += 1
      if (this.rateLimitGate) {
        await this.rateLimitGate.assertAllowed({
          scopeKey: params.scopeKey,
          tier: params.tier,
        })
      }

      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

      let response: Response
      try {
        response = await this.fetchImpl(url.toString(), {
          method: params.method,
          headers,
          body: params.body ? JSON.stringify(params.body) : undefined,
          signal: controller.signal,
        })
      } catch (error) {
        clearTimeout(timeoutId)
        if (canRetryAmbiguous && attempt <= MAX_RETRY_ATTEMPTS) {
          await this.sleepFn(200 * attempt)
          continue
        }
        console.error("[ThreeCPlusDialerProvider] network error", {
          method: params.method,
          path: params.path,
          error: error instanceof Error ? error.message : String(error),
        })
        throw new DialerProviderError({
          status: 503,
          code: "DIALER_NETWORK_ERROR",
          publicMessage: sanitizeDialerErrorMessage(null, 503),
        })
      } finally {
        clearTimeout(timeoutId)
      }

      if (response.status === 204) {
        return {
          body: null,
          rateLimitLimit: parseIntHeader(response.headers.get("X-RateLimit-Limit")),
          rateLimitRemaining: parseIntHeader(response.headers.get("X-RateLimit-Remaining")),
        }
      }

      const rawText = await response.text()
      let parsedBody: unknown = null
      if (rawText) {
        try {
          parsedBody = JSON.parse(rawText)
        } catch {
          parsedBody = null
        }
      }

      if (response.ok) {
        return {
          body: parsedBody,
          rateLimitLimit: parseIntHeader(response.headers.get("X-RateLimit-Limit")),
          rateLimitRemaining: parseIntHeader(response.headers.get("X-RateLimit-Remaining")),
        }
      }

      const errRecord = asRecord(parsedBody)
      const transactionId = parseStringOrNull(errRecord.transaction_id)
      const rawMessage =
        parseStringOrNull(errRecord.detail) ??
        parseStringOrNull(errRecord.title) ??
        parseStringOrNull(errRecord.message)

      if (response.status === 429) {
        const retryAfterHeader = parseIntHeader(response.headers.get("Retry-After")) ?? 2
        if (this.rateLimitGate) {
          await this.rateLimitGate.recordCooldown(params.scopeKey, retryAfterHeader)
        }
        if (attempt <= MAX_RETRY_ATTEMPTS) {
          await this.sleepFn(Math.min(retryAfterHeader, 3) * 1000)
          continue
        }
        throw new DialerProviderError({
          status: 429,
          code: "DIALER_RATE_LIMITED",
          transactionId,
          retryAfterSeconds: retryAfterHeader,
          rawMessage: rawMessage ?? undefined,
        })
      }

      if (canRetryAmbiguous && response.status >= 500 && attempt <= MAX_RETRY_ATTEMPTS) {
        await this.sleepFn(250 * 2 ** (attempt - 1))
        continue
      }

      console.error("[ThreeCPlusDialerProvider] request failed", {
        method: params.method,
        path: params.path,
        status: response.status,
        transactionId,
      })

      throw new DialerProviderError({
        status: response.status,
        code: `DIALER_HTTP_${response.status}`,
        transactionId,
        rawMessage: rawMessage ?? undefined,
      })
    }
  }
}
