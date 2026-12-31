export type BridgeAgentState =
  | "offline"
  | "connecting"
  | "idle"
  | "on_call"
  | "acw"
  | "work_break"
  | "manual"

export type BridgeRealtimeEventType =
  | "agent_state_changed"
  | "agent_login_failed"
  | "agent_force_logout"
  | "call_connected"
  | "call_answered"
  | "call_not_answered"
  | "call_failed"
  | "call_finished"
  | "call_qualified"
  | "call_history_created"
  | "agent_schedule"

export interface BridgeRealtimeEvent {
  readonly type: BridgeRealtimeEventType
  readonly teamId: string
  readonly externalAgentId: number | null
  readonly externalCallSid: string | null
  readonly externalCampaignId: number | null
  readonly agentState?: BridgeAgentState
  readonly reason?: string | null
  readonly occurredAt: string
}

export const SUPPORTED_SOCKET_EVENTS = [
  "agent-is-connected",
  "agent-login-failed",
  "agent-is-idle",
  "call-was-connected",
  "manual-call-was-answered",
  "call-was-not-answered",
  "call-was-failed",
  "call-was-finished",
  "agent-in-acw",
  "agent-entered-work-break",
  "agent-left-work-break",
  "agent-entered-manual",
  "agent-left-manual",
  "manual-call-was-qualified",
  "call-history-was-created",
  "agent-schedule",
  "agent-was-logged-out",
  "force-logout",
] as const

export type SupportedSocketEvent = (typeof SUPPORTED_SOCKET_EVENTS)[number]

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function parseString(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  return null
}

function parseNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export function mapSocketEventToBridgeEvent(input: {
  readonly eventName: string
  readonly payload: unknown
  readonly teamId: string
  readonly externalAgentId: number
  readonly nowIso?: string
}): BridgeRealtimeEvent | null {
  const data = asRecord(input.payload)
  const call = asRecord(data.call ?? data.callHistory ?? data.call_history ?? data)
  const campaign = asRecord(call.campaign ?? data.campaign)
  const occurredAt = input.nowIso ?? new Date().toISOString()

  const externalCallSid =
    parseString(call.sid) ?? parseString(call._id) ?? parseString(call.call_sid)
  const externalCampaignId =
    parseNumber(call.campaign_id) ?? parseNumber(campaign.id) ?? parseNumber(data.campaign_id)

  const base = {
    teamId: input.teamId,
    externalAgentId: input.externalAgentId,
    externalCallSid,
    externalCampaignId,
    occurredAt,
  }

  switch (input.eventName) {
    case "agent-is-connected":
    case "agent-is-idle":
    case "agent-left-work-break":
    case "agent-left-manual":
      return { ...base, type: "agent_state_changed", agentState: "idle" }
    case "agent-login-failed":
      return {
        ...base,
        type: "agent_login_failed",
        agentState: "offline",
        reason: "login_failed",
      }
    case "agent-in-acw":
      return { ...base, type: "agent_state_changed", agentState: "acw" }
    case "agent-entered-work-break":
      return { ...base, type: "agent_state_changed", agentState: "work_break" }
    case "agent-entered-manual":
      return { ...base, type: "agent_state_changed", agentState: "manual" }
    case "agent-was-logged-out":
      return { ...base, type: "agent_state_changed", agentState: "offline" }
    case "force-logout":
      return {
        ...base,
        type: "agent_force_logout",
        agentState: "offline",
        reason: "force_logout",
      }
    case "call-was-connected":
      return { ...base, type: "call_connected", agentState: "on_call" }
    case "manual-call-was-answered":
      return { ...base, type: "call_answered", agentState: "on_call" }
    case "call-was-not-answered":
      return { ...base, type: "call_not_answered" }
    case "call-was-failed":
      return { ...base, type: "call_failed" }
    case "call-was-finished":
      return { ...base, type: "call_finished" }
    case "manual-call-was-qualified":
      return { ...base, type: "call_qualified" }
    case "call-history-was-created":
      return { ...base, type: "call_history_created" }
    case "agent-schedule":
      return { ...base, type: "agent_schedule" }
    default:
      return null
  }
}
