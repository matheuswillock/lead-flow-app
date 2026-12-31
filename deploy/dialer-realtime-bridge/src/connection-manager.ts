import { SUPPORTED_SOCKET_EVENTS, mapSocketEventToBridgeEvent } from "./event-mapper.js"
import type { IBridgeBroadcaster } from "./broadcaster.js"

export interface BridgeTarget {
  readonly connectionKey: string
  readonly teamId: string
  readonly externalAgentId: number
  readonly agentServiceToken: string
  readonly agentTopic: string
  readonly teamLiveTopic: string
}

export interface BridgeSocketHandle {
  on(event: string, listener: (payload: unknown) => void): void
  disconnect(): void
}

export type BridgeSocketFactory = (target: BridgeTarget) => BridgeSocketHandle

interface ActiveConnection {
  readonly target: BridgeTarget
  readonly socket: BridgeSocketHandle
}

export class BridgeConnectionManager {
  private readonly connections = new Map<string, ActiveConnection>()

  constructor(
    private readonly socketFactory: BridgeSocketFactory,
    private readonly broadcaster: IBridgeBroadcaster,
  ) {}

  get activeCount(): number {
    return this.connections.size
  }

  reconcile(targets: BridgeTarget[]): { opened: number; closed: number } {
    const desired = new Map<string, BridgeTarget>()
    for (const target of targets) {
      desired.set(target.connectionKey, target)
    }

    let closed = 0
    for (const [key, active] of this.connections.entries()) {
      const next = desired.get(key)
      // Revogar token na discadora não fecha socket aberto: encerramos ativamente aqui.
      const tokenChanged = next && next.agentServiceToken !== active.target.agentServiceToken
      if (!next || tokenChanged) {
        active.socket.disconnect()
        this.connections.delete(key)
        closed += 1
      }
    }

    let opened = 0
    for (const [key, target] of desired.entries()) {
      if (this.connections.has(key)) continue
      const socket = this.socketFactory(target)
      for (const eventName of SUPPORTED_SOCKET_EVENTS) {
        socket.on(eventName, (payload) => {
          const normalized = mapSocketEventToBridgeEvent({
            eventName,
            payload,
            teamId: target.teamId,
            externalAgentId: target.externalAgentId,
          })
          if (!normalized) return
          void this.broadcaster.publish([target.agentTopic, target.teamLiveTopic], normalized)
        })
      }
      this.connections.set(key, { target, socket })
      opened += 1
    }

    return { opened, closed }
  }

  closeAll(): void {
    for (const active of this.connections.values()) {
      active.socket.disconnect()
    }
    this.connections.clear()
  }
}
