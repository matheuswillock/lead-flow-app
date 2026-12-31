export type DialerKillSwitchReason =
  | "global_disabled"
  | "team_disabled"
  | "feature_unavailable"

export type DialerEnvMap = Readonly<Record<string, string | undefined>>

export interface DialerKillSwitchInput {
  readonly env?: DialerEnvMap
  readonly teamConfigEnabled: boolean
  readonly hasFeatureAccess: boolean
}

export interface DialerKillSwitchState {
  readonly enabled: boolean
  readonly reason?: DialerKillSwitchReason
}

export function isDialerGloballyEnabled(env: DialerEnvMap = process.env): boolean {
  const raw = env.DIALER_ENABLED?.trim().toLowerCase()
  if (raw === "false" || raw === "0" || raw === "off") {
    return false
  }
  return true
}

export function resolveDialerKillSwitchState(
  input: DialerKillSwitchInput,
): DialerKillSwitchState {
  if (!isDialerGloballyEnabled(input.env)) {
    return { enabled: false, reason: "global_disabled" }
  }
  if (!input.hasFeatureAccess) {
    return { enabled: false, reason: "feature_unavailable" }
  }
  if (!input.teamConfigEnabled) {
    return { enabled: false, reason: "team_disabled" }
  }
  return { enabled: true }
}
