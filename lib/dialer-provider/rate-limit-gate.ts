import { DialerProviderError } from "./error-sanitizer"
import type { DialerRateLimitTier } from "./types"

export const DEFAULT_DIALER_RATE_LIMIT_PER_MIN = 8500
export const DIALER_RATE_LIMIT_WINDOW_MS = 60_000

const CRITICAL_TIER_RATIO = 0.98
const ANALYTICAL_TIER_RATIO = 0.7

export interface DialerRateLimitConsumeResult {
  readonly allowed: boolean
  readonly retryAfterSeconds: number
}

export interface IDialerRateLimitStore {
  consumeWindow(
    key: string,
    limit: number,
    windowMs: number,
    now: Date,
  ): Promise<DialerRateLimitConsumeResult>
  setCooldown(key: string, retryAfterSeconds: number, now: Date): Promise<void>
  getCooldownRemainingSeconds(key: string, now: Date): Promise<number>
}

export interface DialerRateLimitGateOptions {
  readonly budgetPerMinute?: number
  readonly now?: () => Date
}

export function resolveDialerBudgetPerMinute(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.DIALER_RATE_LIMIT_PER_MIN?.trim()
  if (!raw) return DEFAULT_DIALER_RATE_LIMIT_PER_MIN
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < 10) {
    return DEFAULT_DIALER_RATE_LIMIT_PER_MIN
  }
  return parsed
}

export class DialerRateLimitGate {
  private readonly budgetPerMinute: number
  private readonly now: () => Date

  constructor(
    private readonly store: IDialerRateLimitStore,
    options: DialerRateLimitGateOptions = {},
  ) {
    this.budgetPerMinute = options.budgetPerMinute ?? resolveDialerBudgetPerMinute()
    this.now = options.now ?? (() => new Date())
  }

  async assertAllowed(params: {
    readonly scopeKey: string
    readonly tier: DialerRateLimitTier
  }): Promise<void> {
    const now = this.now()
    const cooldownKey = `dialer:cooldown:${params.scopeKey}`
    const cooldownSeconds = await this.store.getCooldownRemainingSeconds(cooldownKey, now)
    if (cooldownSeconds > 0) {
      throw new DialerProviderError({
        status: 429,
        code: "DIALER_RATE_LIMIT_COOLDOWN",
        retryAfterSeconds: cooldownSeconds,
      })
    }

    const ratio = params.tier === "OPERATOR_CRITICAL" ? CRITICAL_TIER_RATIO : ANALYTICAL_TIER_RATIO
    const tierLimit = Math.max(1, Math.floor(this.budgetPerMinute * ratio))
    const windowKey = `dialer:window:${params.scopeKey}:${params.tier}`
    const result = await this.store.consumeWindow(
      windowKey,
      tierLimit,
      DIALER_RATE_LIMIT_WINDOW_MS,
      now,
    )

    if (!result.allowed) {
      throw new DialerProviderError({
        status: 429,
        code:
          params.tier === "OPERATOR_CRITICAL"
            ? "DIALER_RATE_LIMIT_CRITICAL_EXCEEDED"
            : "DIALER_RATE_LIMIT_ANALYTICAL_THROTTLED",
        retryAfterSeconds: result.retryAfterSeconds,
      })
    }
  }

  async recordCooldown(scopeKey: string, retryAfterSeconds: number): Promise<void> {
    const safeSeconds = Math.max(1, Math.min(300, Math.ceil(retryAfterSeconds)))
    await this.store.setCooldown(`dialer:cooldown:${scopeKey}`, safeSeconds, this.now())
  }
}
