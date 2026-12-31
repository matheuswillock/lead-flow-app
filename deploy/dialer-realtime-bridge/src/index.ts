import http from "node:http"
import { io } from "socket.io-client"
import { loadBridgeConfig } from "./config.js"
import { SupabaseBridgeBroadcaster } from "./broadcaster.js"
import { BridgeConnectionManager, type BridgeTarget } from "./connection-manager.js"

const config = loadBridgeConfig()
const broadcaster = new SupabaseBridgeBroadcaster(
  config.SUPABASE_URL,
  config.SUPABASE_SERVICE_ROLE_KEY,
)

const manager = new BridgeConnectionManager(
  (target) =>
    io(config.DIALER_SOCKET_URL, {
      transports: ["websocket"],
      reconnection: true,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 15000,
      query: {
        token: target.agentServiceToken,
        agent_id: String(target.externalAgentId),
      },
    }),
  broadcaster,
)

let lastSyncOkAt: string | null = null
let lastSyncError: string | null = null

async function syncTargets(): Promise<void> {
  try {
    const response = await fetch(config.STUDIO_BRIDGE_TARGETS_URL, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${config.DIALER_BRIDGE_API_TOKEN}`,
      },
    })
    if (!response.ok) {
      throw new Error(`targets_http_${response.status}`)
    }
    const body = (await response.json()) as {
      isValid?: boolean
      result?: { enabled?: boolean; targets?: BridgeTarget[] }
    }
    const targets = body.isValid && body.result?.enabled ? (body.result.targets ?? []) : []
    const diff = manager.reconcile(targets)
    lastSyncOkAt = new Date().toISOString()
    lastSyncError = null
    if (diff.opened > 0 || diff.closed > 0) {
      console.info("[dialer-realtime-bridge] reconciled", {
        ...diff,
        active: manager.activeCount,
      })
    }
  } catch (error) {
    lastSyncError = error instanceof Error ? error.message : String(error)
    console.warn("[dialer-realtime-bridge] sync failed", { error: lastSyncError })
  }
}

const server = http.createServer((req, res) => {
  if (req.url === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json" })
    res.end(
      JSON.stringify({
        ok: true,
        activeSockets: manager.activeCount,
        lastSyncOkAt,
        lastSyncError,
      }),
    )
    return
  }
  res.writeHead(404)
  res.end()
})

server.listen(config.HEALTH_PORT, "0.0.0.0", () => {
  console.info("[dialer-realtime-bridge] listening", { port: config.HEALTH_PORT })
})

void syncTargets()
const intervalId = setInterval(() => {
  void syncTargets()
}, config.SYNC_INTERVAL_MS)

function shutdown(signal: string): void {
  console.info("[dialer-realtime-bridge] shutting down", { signal })
  clearInterval(intervalId)
  manager.closeAll()
  server.close(() => {
    process.exit(0)
  })
}

process.on("SIGTERM", () => shutdown("SIGTERM"))
process.on("SIGINT", () => shutdown("SIGINT"))
