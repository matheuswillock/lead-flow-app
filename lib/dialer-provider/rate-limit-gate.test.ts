import { describe, expect, it } from "bun:test"
import {
  DialerRateLimitGate,
  type IDialerRateLimitStore,
} from "./rate-limit-gate"

function createMemoryStore(): IDialerRateLimitStore {
  const counts = new Map<string, number>()
  const cooldowns = new Map<string, number>()

  return {
    async consumeWindow(key, limit, _windowMs, _now) {
      const current = counts.get(key) ?? 0
      if (current >= limit) {
        return { allowed: false, retryAfterSeconds: 30 }
      }
      counts.set(key, current + 1)
      return { allowed: true, retryAfterSeconds: 30 }
    },
    async setCooldown(key, retryAfterSeconds, now) {
      cooldowns.set(key, now.getTime() + retryAfterSeconds * 1000)
    },
    async getCooldownRemainingSeconds(key, now) {
      const until = cooldowns.get(key)
      if (!until || until <= now.getTime()) return 0
      return Math.ceil((until - now.getTime()) / 1000)
    },
  }
}

describe("DialerRateLimitGate", () => {
  it("throttles analytical tier at 70% while allowing operator critical tier up to 98%", async () => {
    const gate = new DialerRateLimitGate(createMemoryStore(), {
      budgetPerMinute: 10,
      now: () => new Date("2026-12-29T12:00:00Z"),
    })

    for (let i = 0; i < 7; i += 1) {
      await gate.assertAllowed({ scopeKey: "acct", tier: "SGS_ANALYTICAL" })
    }
    await expect(
      gate.assertAllowed({ scopeKey: "acct", tier: "SGS_ANALYTICAL" }),
    ).rejects.toMatchObject({ status: 429, code: "DIALER_RATE_LIMIT_ANALYTICAL_THROTTLED" })

    await gate.assertAllowed({ scopeKey: "acct", tier: "OPERATOR_CRITICAL" })
  })

  it("blocks both tiers while a 429 Retry-After cooldown is active", async () => {
    const gate = new DialerRateLimitGate(createMemoryStore(), {
      budgetPerMinute: 100,
      now: () => new Date("2026-12-29T12:00:00Z"),
    })

    await gate.recordCooldown("acct", 12)

    await expect(
      gate.assertAllowed({ scopeKey: "acct", tier: "OPERATOR_CRITICAL" }),
    ).rejects.toMatchObject({
      status: 429,
      code: "DIALER_RATE_LIMIT_COOLDOWN",
      retryAfterSeconds: 12,
    })
  })
})
