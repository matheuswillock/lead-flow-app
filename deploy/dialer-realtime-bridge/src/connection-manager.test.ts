import { describe, expect, it } from "bun:test"
import {
  BridgeConnectionManager,
  type BridgeSocketHandle,
  type BridgeTarget,
} from "./connection-manager"

function createTarget(overrides: Partial<BridgeTarget> = {}): BridgeTarget {
  return {
    connectionKey: "team-1:77",
    teamId: "team-1",
    externalAgentId: 77,
    agentServiceToken: "token-v1",
    agentTopic: "dialer:team:team-1:agent:77",
    teamLiveTopic: "dialer:team:team-1:live",
    ...overrides,
  }
}

describe("BridgeConnectionManager", () => {
  it("opens sockets, forwards mapped events, and immediately disconnects removed or rotated targets", () => {
    const sockets: Array<{
      disconnected: boolean
      listeners: Map<string, (payload: unknown) => void>
      handle: BridgeSocketHandle
    }> = []
    const published: Array<{ topics: string[]; type: string }> = []

    const manager = new BridgeConnectionManager(
      () => {
        const entry = {
          disconnected: false,
          listeners: new Map<string, (payload: unknown) => void>(),
          handle: {
            on(event: string, listener: (payload: unknown) => void) {
              entry.listeners.set(event, listener)
            },
            disconnect() {
              entry.disconnected = true
            },
          },
        }
        sockets.push(entry)
        return entry.handle
      },
      {
        async publish(topics, event) {
          published.push({ topics, type: event.type })
        },
      },
    )

    expect(manager.reconcile([createTarget()])).toEqual({ opened: 1, closed: 0 })
    expect(manager.activeCount).toBe(1)

    sockets[0]?.listeners.get("agent-entered-manual")?.({})
    expect(published[0]).toEqual({
      topics: ["dialer:team:team-1:agent:77", "dialer:team:team-1:live"],
      type: "agent_state_changed",
    })

    // Token rotation closes old socket and opens a fresh one.
    expect(manager.reconcile([createTarget({ agentServiceToken: "token-v2" })])).toEqual({
      opened: 1,
      closed: 1,
    })
    expect(sockets[0]?.disconnected).toBe(true)
    expect(sockets[1]?.disconnected).toBe(false)

    // Removal closes socket immediately.
    expect(manager.reconcile([])).toEqual({ opened: 0, closed: 1 })
    expect(sockets[1]?.disconnected).toBe(true)
    expect(manager.activeCount).toBe(0)
  })
})
