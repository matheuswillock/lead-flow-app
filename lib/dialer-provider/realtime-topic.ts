import type { DialerAgentState, DialerWebhookEventName } from "./types"

export type DialerRealtimeEventType =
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
  | "seat_revoked"
  | "team_dialer_toggled"

export interface DialerRealtimeEvent {
  readonly type: DialerRealtimeEventType
  readonly teamId: string
  readonly externalAgentId: number | null
  readonly externalCallSid?: string | null
  readonly externalCampaignId?: number | null
  readonly agentState?: DialerAgentState
  readonly webhookEvent?: DialerWebhookEventName
  readonly reason?: string | null
  readonly occurredAt: string
}

export function getDialerAgentChannelTopic(teamId: string, externalAgentId: number): string {
  return `dialer:team:${teamId}:agent:${externalAgentId}`
}

export function getDialerTeamLiveChannelTopic(teamId: string): string {
  return `dialer:team:${teamId}:live`
}
