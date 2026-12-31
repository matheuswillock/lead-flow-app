import type { SelfCheckoutCycle } from "@/lib/self-checkout/contracts"
import { normalizeRenewalCycle } from "@/lib/payment-provider/renewal-cycle"

export type AddonBillingCycle = SelfCheckoutCycle

export const WHATSAPP_STUDIO_MONTHLY_PRICE = 59.9

export interface AddonCycleOption {
  cycle: SelfCheckoutCycle
  label: string
  shortLabel: string
  months: number
  monthlyPrice: number
  totalAmount: number
  matchesSubscriptionCycle: boolean
}

const CYCLE_DEFINITIONS: ReadonlyArray<{
  cycle: SelfCheckoutCycle
  label: string
  shortLabel: string
  months: number
}> = [
  { cycle: "monthly", label: "Mensal (1 mês)", shortLabel: "Mensal", months: 1 },
  { cycle: "quarterly", label: "Trimestral (3 meses)", shortLabel: "Trimestral", months: 3 },
  { cycle: "semiannual", label: "Semestral (6 meses)", shortLabel: "Semestral", months: 6 },
  { cycle: "annual", label: "Anual (12 meses)", shortLabel: "Anual", months: 12 },
]

const roundMoney = (value: number) => Math.round(value * 100) / 100

export function resolveCycleMonths(cycle: string | null | undefined): number {
  if (!cycle) return 1
  return CYCLE_DEFINITIONS.find((item) => item.cycle === cycle)?.months ?? 1
}

export function resolveAddonCycleLabel(cycle: string | null | undefined): string {
  const normalized = normalizeRenewalCycle(cycle)
  return CYCLE_DEFINITIONS.find((item) => item.cycle === normalized)?.label ?? "Mensal (1 mês)"
}

/**
 * Retorna os prazos permitidos para contratação do add-on: sempre Mensal (1m) e qualquer
 * prazo menor ou igual ao ciclo atual da assinatura do Master (nunca maior).
 */
export function resolveAllowedAddonCycles(
  currentSubscriptionCycle: string | null | undefined,
  monthlyPrice: number = WHATSAPP_STUDIO_MONTHLY_PRICE,
): AddonCycleOption[] {
  const normalizedCurrent = normalizeRenewalCycle(currentSubscriptionCycle) ?? "monthly"
  const maxMonths = resolveCycleMonths(normalizedCurrent)

  return CYCLE_DEFINITIONS.filter((item) => item.months <= maxMonths).map((item) => ({
    cycle: item.cycle,
    label: item.label,
    shortLabel: item.shortLabel,
    months: item.months,
    monthlyPrice: roundMoney(monthlyPrice),
    totalAmount: roundMoney(monthlyPrice * item.months),
    matchesSubscriptionCycle: item.cycle === normalizedCurrent,
  }))
}

export function isAddonCycleAllowedForSubscription(
  requestedCycle: SelfCheckoutCycle,
  currentSubscriptionCycle: string | null | undefined,
): boolean {
  const maxMonths = resolveCycleMonths(normalizeRenewalCycle(currentSubscriptionCycle))
  return resolveCycleMonths(requestedCycle) <= maxMonths
}

export function resolveAddonCycleForMonths(months: number): AddonBillingCycle {
  if (months >= 12) return "annual"
  if (months >= 6) return "semiannual"
  if (months >= 3) return "quarterly"
  return "monthly"
}

export function resolveAddonDurationLabel(months: number): string {
  return months === 1 ? "1 mês" : `${months} meses`
}

/**
 * Calcula quantos meses fechados ainda restam até o vencimento atual do ciclo do Master,
 * limitado entre 1 e o total de meses do ciclo contratado.
 */
export function calculateRemainingFullMonths(
  nextDueDate: Date | string | null | undefined,
  currentSubscriptionCycle: string | null | undefined,
  now: Date = new Date(),
): { remainingMonths: number; maxMonths: number } {
  const normalizedCycle = normalizeRenewalCycle(currentSubscriptionCycle) ?? "monthly"
  const maxMonths = resolveCycleMonths(normalizedCycle)
  if (!nextDueDate) {
    return { remainingMonths: maxMonths, maxMonths }
  }
  const due = typeof nextDueDate === "string" ? new Date(nextDueDate) : nextDueDate
  if (Number.isNaN(due.getTime()) || due.getTime() <= now.getTime()) {
    return { remainingMonths: 1, maxMonths }
  }

  let monthsDiff =
    (due.getUTCFullYear() - now.getUTCFullYear()) * 12 +
    (due.getUTCMonth() - now.getUTCMonth())
  if (due.getUTCDate() < now.getUTCDate()) {
    monthsDiff -= 1
  }
  const remainingMonths = Math.max(1, Math.min(maxMonths, monthsDiff))
  return { remainingMonths, maxMonths }
}
