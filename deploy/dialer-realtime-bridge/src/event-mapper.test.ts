import { describe, expect, it } from "bun:test"
import { mapSocketEventToBridgeEvent } from "./event-mapper"

describe("bridge event mapper", () => {
  it("maps agent state and call events to white-label events without leaking secrets", () => {
    const connected = mapSocketEventToBridgeEvent({
      eventName: "agent-is-connected",
      payload: { campaign_id: 123, token: "3cs_secret_should_not_leak" },
      teamId: "team-1",
      externalAgentId: 77,
      nowIso: "2026-12-29T12:00:00.000Z",
    })

    expect(connected).toEqual({
      teamId: "team-1",
      externalAgentId: 77,
      externalCallSid: null,
      externalCampaignId: 123,
      occurredAt: "2026-12-29T12:00:00.000Z",
      type: "agent_state_changed",
      agentState: "idle",
    })

    const forceLogout = mapSocketEventToBridgeEvent({
      eventName: "force-logout",
      payload: {},
      teamId: "team-1",
      externalAgentId: 77,
      nowIso: "2026-12-29T12:00:00.000Z",
    })
    expect(forceLogout?.type).toBe("agent_force_logout")
    expect(forceLogout?.agentState).toBe("offline")
  })

  it("returns null for unknown events", () => {
    expect(
      mapSocketEventToBridgeEvent({
        eventName: "unsupported-event",
        payload: {},
        teamId: "team-1",
        externalAgentId: 1,
      }),
    ).toBeNull()
  })
})
