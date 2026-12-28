import { toBillingCycle } from "@/lib/billing/resolvePrice"
import { resolveRenewedPeriod } from "./renewalQuote"

const dayOf = (date: Date) => date.toISOString().slice(0, 10)

/**
 * Efeito, na assinatura, da baixa externa de uma renovação recorrente. Aplica a mesma regra da
 * regularização paga (`resolveRenewedPeriod`): um ciclo somado ao vencimento anterior ou, com
 * atraso maior que o ciclo, à data da baixa. Devolve
 * `null` quando a baixa não deve mexer na assinatura: cancelada, ou fatura mais antiga que o
 * vencimento atual (o ciclo dela já foi coberto).
 */
export function resolveExternalRenewal(input: {
  subscriptionStatus: string | null
  subscriptionCycle: string | null
  currentDueDate: Date | null
  chargeDueDate: Date | null
  now: Date
}): { nextDueDate: Date } | null {
  if (input.subscriptionStatus === "canceled") return null
  if (
    input.chargeDueDate &&
    input.currentDueDate &&
    dayOf(input.chargeDueDate) < dayOf(input.currentDueDate)
  ) {
    return null
  }
  const cycle = input.subscriptionCycle ? (toBillingCycle(input.subscriptionCycle) ?? "") : ""
  const { nextDueDate } = resolveRenewedPeriod({
    cycle,
    currentDueDate: input.currentDueDate,
    now: input.now,
  })
  return { nextDueDate }
}
