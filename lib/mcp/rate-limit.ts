const WINDOW_MS = 60_000
const MAX_REQUESTS_PER_USER_CLIENT = 120
const MAX_REQUESTS_PER_IP = 240

const bucketMap = new Map<string, { count: number; resetAt: number }>()

function consumeBucket(key: string, limit: number): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now()
  const entry = bucketMap.get(key)
  if (!entry || now > entry.resetAt) {
    bucketMap.set(key, { count: 1, resetAt: now + WINDOW_MS })
    return { allowed: true, retryAfterSeconds: 0 }
  }
  entry.count += 1
  if (entry.count > limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    }
  }
  return { allowed: true, retryAfterSeconds: 0 }
}

export function checkMcpRateLimit(params: {
  ip: string
  clientId: string
  profileId: string
}): { allowed: boolean; retryAfterSeconds: number } {
  const ipCheck = consumeBucket(`ip:${params.ip}`, MAX_REQUESTS_PER_IP)
  if (!ipCheck.allowed) return ipCheck

  return consumeBucket(
    `client:${params.clientId}:profile:${params.profileId}`,
    MAX_REQUESTS_PER_USER_CLIENT
  )
}
