export type DialerProviderKey = string

export type DialerLicenseSeatStatus = "AVAILABLE" | "ASSIGNED" | "SUSPENDED" | "REVOKED"

export type DialerCallDirection = "OUTBOUND" | "INBOUND" | "MANUAL"

export type DialerRateLimitTier = "OPERATOR_CRITICAL" | "SGS_ANALYTICAL"

export type DialerAgentState =
  | "offline"
  | "connecting"
  | "idle"
  | "on_call"
  | "acw"
  | "work_break"
  | "manual"

export type DialerWebhookEventName = "call-was-connected" | "call-history-was-created"
