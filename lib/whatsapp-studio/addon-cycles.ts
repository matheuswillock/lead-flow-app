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
