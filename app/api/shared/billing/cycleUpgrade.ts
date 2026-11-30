import { addMonths } from "./renewalQuote"
import type { SelfCheckoutCycle } from "@/lib/self-checkout/contracts"

/** Ordem dos prazos, do mais curto ao mais longo: upgrade é ir para um prazo mais longo, nunca para um menor. */
const CYCLE_RANK: Readonly<Record<SelfCheckoutCycle, number>> = {
  monthly: 1,
  quarterly: 2,
  quadrimester: 3,
  semiannual: 4,
  annual: 5,
}

/** Dias do prazo para o crédito linear (mesma aproximação de calendário do pró-rata do backoffice). */
const CYCLE_DAYS: Readonly<Record<SelfCheckoutCycle, number>> = {
  monthly: 30,
  quarterly: 90,
  quadrimester: 120,
  semiannual: 180,
  annual: 365,
}

const MS_PER_DAY = 86_400_000

/**
 * Validade da cotação do upgrade: a mesma do checkout de add-on (24 h). O crédito é calculado na
 * criação; um pagamento confirmado depois disso pagaria menos do que o prazo restante vale, então
 * a aplicação recusa e o pagamento vai para revisão manual.
 */
export const CYCLE_UPGRADE_QUOTE_TTL_MS = 24 * 60 * 60 * 1000
const roundMoney = (value: number) => Math.round(value * 100) / 100

export function isKnownCycle(cycle: string | null | undefined): cycle is SelfCheckoutCycle {
  return typeof cycle === "string" && Object.prototype.hasOwnProperty.call(CYCLE_RANK, cycle)
}

/** `true` só quando o prazo novo é estritamente mais longo que o atual. */
export function isCycleUpgrade(current: string | null | undefined, target: string): boolean {
  if (!isKnownCycle(current) || !isKnownCycle(target)) return false
  return CYCLE_RANK[target] > CYCLE_RANK[current]
}

export type CycleUpgradeCharge = {
  /** Crédito dos dias não usados do prazo atual. */
  credit: number
  /** Valor a pagar agora: prazo novo cheio menos o crédito. */
  amountDue: number
  /** Dias restantes do prazo atual considerados no crédito. */
  remainingDays: number
  /** O prazo novo começa na confirmação do pagamento. */
  newDueDate: Date
}

/**
 * Valor do upgrade de prazo (D28c): o prazo novo inteiro menos o crédito linear dos dias que
 * sobram do prazo atual. O prazo novo começa na confirmação, então o novo vencimento é a data do
 * pagamento mais os meses do prazo. Devolve `null` quando não há prazo restante a creditar ou o
 * resultado não é um valor a cobrar, para o chamador recusar em vez de cobrar errado.
 */
export function calculateCycleUpgradeCharge(input: {
  currentCycle: SelfCheckoutCycle
  /** Total do prazo atual para esta conta (plano mais adicionais). */
  currentCycleTotal: number
  currentDueDate: Date | null
  targetMonths: number
  targetTotal: number
  now: Date
}): CycleUpgradeCharge | null {
  const { currentCycle, currentCycleTotal, currentDueDate, targetMonths, targetTotal, now } = input
  if (!currentDueDate) return null

  const remainingMs = currentDueDate.getTime() - now.getTime()
  if (remainingMs <= 0) return null

  const cycleDays = CYCLE_DAYS[currentCycle]
  const remainingDays = Math.min(Math.ceil(remainingMs / MS_PER_DAY), cycleDays)
  const credit = roundMoney(currentCycleTotal * (remainingDays / cycleDays))
  const amountDue = roundMoney(targetTotal - credit)
  if (!(amountDue > 0)) return null

  return { credit, amountDue, remainingDays, newDueDate: addMonths(now, targetMonths) }
}
