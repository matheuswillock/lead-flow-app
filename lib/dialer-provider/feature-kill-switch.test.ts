import { describe, expect, it } from "bun:test"
import {
  isDialerGloballyEnabled,
  resolveDialerKillSwitchState,
} from "./feature-kill-switch"

describe("feature kill switch", () => {
  it("defaults to enabled globally and respects false/0/off", () => {
    expect(isDialerGloballyEnabled({})).toBe(true)
    expect(isDialerGloballyEnabled({ DIALER_ENABLED: "true" })).toBe(true)
    expect(isDialerGloballyEnabled({ DIALER_ENABLED: "false" })).toBe(false)
    expect(isDialerGloballyEnabled({ DIALER_ENABLED: "0" })).toBe(false)
    expect(isDialerGloballyEnabled({ DIALER_ENABLED: "off" })).toBe(false)
  })

  it("resolves global, feature and team gates in priority order", () => {
    expect(
      resolveDialerKillSwitchState({
        env: { DIALER_ENABLED: "false" },
        hasFeatureAccess: true,
        teamConfigEnabled: true,
      }),
    ).toEqual({ enabled: false, reason: "global_disabled" })

    expect(
      resolveDialerKillSwitchState({
        env: {},
        hasFeatureAccess: false,
        teamConfigEnabled: true,
      }),
    ).toEqual({ enabled: false, reason: "feature_unavailable" })

    expect(
      resolveDialerKillSwitchState({
        env: {},
        hasFeatureAccess: true,
        teamConfigEnabled: false,
      }),
    ).toEqual({ enabled: false, reason: "team_disabled" })

    expect(
      resolveDialerKillSwitchState({
        env: {},
        hasFeatureAccess: true,
        teamConfigEnabled: true,
      }),
    ).toEqual({ enabled: true })
  })
})
