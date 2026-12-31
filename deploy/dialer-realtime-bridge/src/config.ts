import { z } from "zod"

const envSchema = z.object({
  STUDIO_BRIDGE_TARGETS_URL: z.string().url(),
  DIALER_BRIDGE_API_TOKEN: z.string().min(16),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(16),
  DIALER_SOCKET_URL: z.string().url().default("https://socket.3c.plus"),
  SYNC_INTERVAL_MS: z.coerce.number().int().min(3000).max(120000).default(15000),
  HEALTH_PORT: z.coerce.number().int().min(1024).max(65535).default(3340),
})

export type BridgeConfig = z.infer<typeof envSchema>

export function loadBridgeConfig(env: NodeJS.ProcessEnv = process.env): BridgeConfig {
  return envSchema.parse(env)
}
