import type { RecurringCharge } from "./contracts"

/**
 * O que fazer com uma recorrência antiga do provedor no dia `today` (decisão 27). Nada muda no
 * provedor antigo antes de um vencimento: a troca acontece só quando o ciclo vence. Cobrança já
 * emitida e em aberto continua pagável no provedor antigo até vencer.
 *
 * - `route`: o ciclo `cycleKey` venceu sem pagamento; parar a recorrência, cancelar `dueChargeIds`
 *   (as vencidas) e depois `futureChargeIds` (emitidas para ciclos seguintes), e passar a conta ao
 *   provedor ativo devendo esse ciclo.
 * - `stop`: um ciclo venceu pago no provedor antigo; parar a emissão de novas cobranças e olhar de
 *   novo em `nextCheckOn`.
 * - `wait`: nenhum vencimento passou; olhar de novo em `nextCheckOn` (`null` = sem data conhecida).
 * - `park`: a dívida é anterior à carência; fica com a regularização, que faz o corte ao pagar.
 */
export type RecurrenceCutoverDecision =
  | {
      readonly kind: "route"
      readonly cycleKey: string
      readonly dueChargeIds: readonly string[]
      readonly futureChargeIds: readonly string[]
    }
  | { readonly kind: "stop"; readonly nextCheckOn: string | null }
  | { readonly kind: "wait"; readonly nextCheckOn: string | null }
  | { readonly kind: "park" }

export type RecurrenceCutoverInput = {
  readonly charges: readonly RecurringCharge[]
  /** Próximo vencimento que a recorrência emitiria; `null` quando desconhecido. */
  readonly nextDueDate: string | null
  /** Hoje em São Paulo (`AAAA-MM-DD`). */
  readonly today: string
  /** Primeiro dia ainda dentro da carência (`AAAA-MM-DD`): vencimentos anteriores ficam com a regularização. */
  readonly graceStart: string
  /** Primeiro dia em que o repasse acompanhou esta recorrência: vencimentos pagos antes dele são histórico. */
  readonly observedFrom: string
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/

/** Dia seguinte a uma data `AAAA-MM-DD`. */
export function nextDateKey(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

/** Data `AAAA-MM-DD` em São Paulo, `days` dias depois de `now` (negativo = antes). */
export function saoPauloDateKey(now: Date, days = 0): string {
  return new Date(now.getTime() + days * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })
}

const byDueDate = (left: RecurringCharge, right: RecurringCharge) => left.dueDate.localeCompare(right.dueDate)

function routeOrPark(cycleKey: string, input: RecurrenceCutoverInput, dueChargeIds: string[], futureChargeIds: string[]) {
  if (cycleKey < input.graceStart) return { kind: "park" } as const
  return { kind: "route", cycleKey, dueChargeIds, futureChargeIds } as const
}

export function decideRecurrenceCutover(input: RecurrenceCutoverInput): RecurrenceCutoverDecision {
  const charges = input.charges.filter((charge) => DATE_KEY.test(charge.dueDate)).sort(byDueDate)
  const open = charges.filter((charge) => charge.status === "OPEN")
  const due = open.filter((charge) => charge.dueDate < input.today)

  if (due.length > 0) {
    const future = open.filter((charge) => charge.dueDate >= input.today)
    return routeOrPark(
      due[0].dueDate,
      input,
      due.map((charge) => charge.externalId),
      future.map((charge) => charge.externalId),
    )
  }

  const nextDueDate = input.nextDueDate && DATE_KEY.test(input.nextDueDate) ? input.nextDueDate : null
  // Nenhuma cobrança emitida para o ciclo que já venceu: ele passa ao provedor ativo.
  if (nextDueDate && nextDueDate < input.today && !charges.some((charge) => charge.dueDate >= nextDueDate)) {
    return routeOrPark(nextDueDate, input, [], [])
  }

  // Próximo vencimento a acompanhar: a primeira cobrança emitida ainda no prazo, ou o próximo que
  // a recorrência emitiria. É no dia seguinte a ele que a troca acontece.
  const upcoming = charges.find((charge) => charge.status !== "CLOSED" && charge.dueDate >= input.today)?.dueDate
  const watch = [upcoming, nextDueDate && nextDueDate >= input.today ? nextDueDate : undefined]
    .filter((date): date is string => Boolean(date))
    .sort()[0]
  const nextCheckOn = watch ? nextDateKey(watch) : null

  const paidCycleDueSinceObserved = charges.some(
    (charge) => charge.status === "PAID" && charge.dueDate >= input.observedFrom && charge.dueDate < input.today,
  )
  return paidCycleDueSinceObserved ? { kind: "stop", nextCheckOn } : { kind: "wait", nextCheckOn }
}
