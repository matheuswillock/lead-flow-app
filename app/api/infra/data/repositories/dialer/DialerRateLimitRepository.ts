import { prisma } from "@/app/api/infra/data/prisma"
import type {
  DialerRateLimitConsumeResult,
  IDialerRateLimitStore,
} from "@/lib/dialer-provider/rate-limit-gate"

const RETENTION_MS = 15 * 60_000

export class DialerRateLimitRepository implements IDialerRateLimitStore {
  async consumeWindow(
    key: string,
    limit: number,
    windowMs: number,
    now: Date,
  ): Promise<DialerRateLimitConsumeResult> {
    const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs)
    const retentionCutoff = new Date(now.getTime() - RETENTION_MS)
    const windowEnd = new Date(windowStart.getTime() + windowMs)
    const retryAfterSeconds = Math.max(1, Math.ceil((windowEnd.getTime() - now.getTime()) / 1000))

    try {
      const rows = await prisma.$queryRaw<Array<{ count: number }>>`
        with expired_windows as (
          delete from dialer_rate_limit_windows
          where "windowStart" < ${retentionCutoff}
        )
        insert into dialer_rate_limit_windows (key, "windowStart", count, "createdAt", "updatedAt")
        values (${key}, ${windowStart}, 1, now(), now())
        on conflict (key, "windowStart") do update
          set count = dialer_rate_limit_windows.count + 1, "updatedAt" = now()
          where dialer_rate_limit_windows.count < ${limit}
        returning count
      `
      return { allowed: rows.length === 1, retryAfterSeconds }
    } catch (error) {
      console.error("[DialerRateLimitRepository.consumeWindow] DB error, failing closed:", error)
      return { allowed: false, retryAfterSeconds }
    }
  }

  async setCooldown(key: string, retryAfterSeconds: number, now: Date): Promise<void> {
    const expiresAt = new Date(now.getTime() + retryAfterSeconds * 1000)
    try {
      await prisma.$queryRaw`
        insert into dialer_rate_limit_windows (key, "windowStart", count, "createdAt", "updatedAt")
        values (${key}, ${expiresAt}, 1, now(), now())
        on conflict (key, "windowStart") do update
          set count = dialer_rate_limit_windows.count + 1, "updatedAt" = now()
      `
    } catch (error) {
      console.error("[DialerRateLimitRepository.setCooldown] DB error:", error)
    }
  }

  async getCooldownRemainingSeconds(key: string, now: Date): Promise<number> {
    try {
      const row = await prisma.dialerRateLimitWindow.findFirst({
        where: {
          key,
          windowStart: { gt: now },
        },
        select: { windowStart: true },
        orderBy: { windowStart: "desc" },
      })
      if (!row) return 0
      return Math.max(1, Math.ceil((row.windowStart.getTime() - now.getTime()) / 1000))
    } catch (error) {
      console.error("[DialerRateLimitRepository.getCooldownRemainingSeconds] DB error:", error)
      return 0
    }
  }
}

export const dialerRateLimitRepository = new DialerRateLimitRepository()
