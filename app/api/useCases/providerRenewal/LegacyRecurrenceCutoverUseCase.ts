import type { RecurringBillingCapability } from "@/lib/payment-provider/contracts"
import { decideRecurrenceCutover, saoPauloDateKey } from "@/lib/payment-provider/recurrence-cutover"
import { Output } from "@/lib/output"

/** Recorrência antiga de uma conta e o andamento do repasse dela ao provedor ativo. */
export type LegacyRecurrenceCandidate = {
  readonly profileId: string
  readonly recurrenceId: string
  readonly externalAccountContext: string
  /** Primeiro dia (`AAAA-MM-DD`) em que o repasse acompanhou a recorrência; hoje, quando ainda não acompanhava. */
  readonly observedFrom: string
  /** Pedido de parada da emissão já feito ao provedor antigo. */
  readonly stoppedAt: Date | null
  readonly routedCycleKey: string | null
  readonly notifiedAt: Date | null
}

export interface LegacyRecurrenceCutoverStore {
  /** Recorrências ainda não repassadas com verificação vencida até `today`, e repassadas sem aviso enviado. */
  listDue(input: { today: string; limit: number; afterProfileId?: string }): Promise<LegacyRecurrenceCandidate[]>
  /** Cria o registro do repasse (se não existe) e o trava para `owner`. `false` quando outra execução o tem. */
  acquireLease(candidate: LegacyRecurrenceCandidate, owner: string, until: Date): Promise<boolean>
  releaseLease(profileId: string, owner: string, outcome: { nextCheckOn?: string | null; error?: string | null }): Promise<void>
  markStopped(profileId: string): Promise<void>
  /** Passa a conta ao provedor ativo devendo o ciclo `cycleKey` (vencimento) e grava o repasse. */
  routeOwedCycle(profileId: string, input: { provider: string; cycleKey: string }): Promise<void>
  markNotified(profileId: string): Promise<void>
}

export type LegacyRecurrenceCutoverDeps = {
  /** Kill switch: desligado, nada no provedor antigo nem na conta é tocado. */
  readonly isEnabled: () => boolean
  readonly store: LegacyRecurrenceCutoverStore
  /** Adapter do provedor dono da recorrência, resolvido pelo registro. */
  readonly billingFor: (candidate: LegacyRecurrenceCandidate) => RecurringBillingCapability
  /** Provedor que o roteador escolhe para a cobrança da renovação. Lança quando nenhum está disponível. */
  readonly selectActiveProvider: () => Promise<string>
  /** Aviso ao master pelo mecanismo único da carência (mesma marca de dedupe). */
  readonly notifyMaster: (profileId: string) => Promise<"sent" | "deduped" | "skipped" | "failed">
  readonly graceDays: number
  readonly newLeaseOwner: () => string
  readonly leaseMs?: number
  readonly batchSize?: number
}

export type LegacyRecurrenceCutoverSummary = {
  stopped: number
  routed: number
  notified: number
  waiting: number
  parked: number
  covered: number
  skipped: number
  failed: number
}

const DEFAULT_BATCH_SIZE = 100
const DEFAULT_LEASE_MS = 5 * 60 * 1000

/** O provedor antigo recusou cancelar porque a cobrança foi paga nesse meio-tempo. */
class ChargePaidDuringCutover extends Error {}

/**
 * Migração da carteira antiga no vencimento (decisão 27). Para cada recorrência ainda no provedor
 * antigo: para a emissão de novas cobranças; deixa a cobrança já emitida pagável até vencer; e,
 * quando um ciclo vence sem pagamento, cancela no provedor antigo o que estiver em aberto e só então
 * passa a conta ao provedor que o roteador escolhe, devendo aquele ciclo. O master é avisado pelo
 * mecanismo da carência e paga no checkout interno de renovação.
 *
 * Idempotente por assinatura e ciclo: o repasse é gravado uma vez por assinatura com o ciclo
 * repassado, e o aviso tem marca própria. Cada conta é travada por lease durante o passo.
 */
export class LegacyRecurrenceCutoverUseCase {
  constructor(private readonly deps: LegacyRecurrenceCutoverDeps) {}

  async execute(now: Date = new Date()): Promise<Output> {
    const summary: LegacyRecurrenceCutoverSummary = {
      stopped: 0,
      routed: 0,
      notified: 0,
      waiting: 0,
      parked: 0,
      covered: 0,
      skipped: 0,
      failed: 0,
    }
    if (!this.deps.isEnabled()) {
      return new Output(true, ["Repasse da carteira antiga desligado"], [], summary)
    }

    const today = saoPauloDateKey(now)
    const graceStart = saoPauloDateKey(now, -this.deps.graceDays)
    const batchSize = this.deps.batchSize ?? DEFAULT_BATCH_SIZE
    const owner = this.deps.newLeaseOwner()
    let afterProfileId: string | undefined

    for (;;) {
      const page = await this.deps.store.listDue({ today, limit: batchSize, afterProfileId })
      for (const candidate of page) {
        afterProfileId = candidate.profileId
        await this.processWithLease(candidate, { now, today, graceStart, owner }, summary)
      }
      if (page.length < batchSize) break
    }

    return new Output(
      summary.failed === 0,
      ["Repasse da carteira antiga executado"],
      summary.failed === 0 ? [] : [`${summary.failed} assinatura(s) não puderam ser repassadas`],
      summary,
    )
  }

  private async processWithLease(
    candidate: LegacyRecurrenceCandidate,
    context: { now: Date; today: string; graceStart: string; owner: string },
    summary: LegacyRecurrenceCutoverSummary,
  ): Promise<void> {
    const until = new Date(context.now.getTime() + (this.deps.leaseMs ?? DEFAULT_LEASE_MS))
    if (!(await this.deps.store.acquireLease(candidate, context.owner, until))) {
      summary.skipped += 1
      return
    }

    let outcome: { nextCheckOn?: string | null; error?: string | null } = {}
    try {
      outcome = await this.process(candidate, context, summary)
    } catch (error) {
      summary.failed += 1
      outcome = { error: error instanceof Error ? error.message : String(error) }
      console.error("[LegacyRecurrenceCutoverUseCase] falha no repasse", { profileId: candidate.profileId, error })
    } finally {
      await this.deps.store.releaseLease(candidate.profileId, context.owner, outcome)
    }
  }

  private async process(
    candidate: LegacyRecurrenceCandidate,
    context: { today: string; graceStart: string },
    summary: LegacyRecurrenceCutoverSummary,
  ): Promise<{ nextCheckOn?: string | null }> {
    if (candidate.routedCycleKey) {
      await this.notify(candidate.profileId, summary)
      return { nextCheckOn: null }
    }

    // Só leitura até a decisão: antes do vencimento nada muda no provedor antigo.
    const billing = this.deps.billingFor(candidate)
    const [charges, recurrence] = await Promise.all([
      billing.listRecurrenceCharges(candidate.recurrenceId),
      billing.getRecurrence(candidate.recurrenceId),
    ])
    const decision = decideRecurrenceCutover({
      charges,
      nextDueDate: recurrence?.nextDueDate ?? null,
      today: context.today,
      graceStart: context.graceStart,
      observedFrom: candidate.observedFrom,
    })

    if (decision.kind === "wait") {
      summary.waiting += 1
      return { nextCheckOn: decision.nextCheckOn }
    }
    if (decision.kind === "park") {
      summary.parked += 1
      return { nextCheckOn: null }
    }
    if (decision.kind === "stop") {
      await this.stop(billing, candidate, summary)
      summary.waiting += 1
      return { nextCheckOn: decision.nextCheckOn }
    }

    // Escolhe o provedor antes de tocar o antigo: sem provedor ativo, nada muda lá e a próxima
    // execução tenta de novo (nunca cai para o provedor antigo).
    const provider = await this.deps.selectActiveProvider()
    await this.stop(billing, candidate, summary)
    try {
      await this.cancelCharges(billing, candidate.recurrenceId, decision.dueChargeIds)
    } catch (error) {
      if (!(error instanceof ChargePaidDuringCutover)) throw error
      summary.covered += 1
      return { nextCheckOn: context.today }
    }
    await this.cancelCharges(billing, candidate.recurrenceId, decision.futureChargeIds)

    await this.deps.store.routeOwedCycle(candidate.profileId, { provider, cycleKey: decision.cycleKey })
    summary.routed += 1
    await this.notify(candidate.profileId, summary)
    return { nextCheckOn: null }
  }

  /**
   * Para a emissão de novas cobranças. A marca é gravada antes da chamada: os eventos de status
   * que o provedor antigo manda em resposta já encontram a recorrência como repassada. A chamada
   * (idempotente) é refeita mesmo com a marca: ela não confirma que o provedor parou, e uma falha
   * depois da marca não pode deixar a recorrência ativa com a conta repassada.
   */
  private async stop(
    billing: RecurringBillingCapability,
    candidate: LegacyRecurrenceCandidate,
    summary: LegacyRecurrenceCutoverSummary,
  ): Promise<void> {
    if (!candidate.stoppedAt) await this.deps.store.markStopped(candidate.profileId)
    await billing.stopRecurrence(candidate.recurrenceId)
    if (!candidate.stoppedAt) summary.stopped += 1
  }

  /**
   * Cancela no provedor antigo e confere relendo as cobranças: o repasse só segue se nenhuma delas
   * ficou em aberto. Paga no meio-tempo interrompe o repasse (o ciclo já foi pago lá).
   */
  private async cancelCharges(billing: RecurringBillingCapability, recurrenceId: string, chargeIds: readonly string[]) {
    if (chargeIds.length === 0) return
    for (const chargeId of chargeIds) {
      if (!(await billing.cancelCharge(chargeId))) break
    }
    const current = new Map(
      (await billing.listRecurrenceCharges(recurrenceId)).map((charge) => [charge.externalId, charge.status]),
    )
    for (const chargeId of chargeIds) {
      const status = current.get(chargeId)
      if (status === "PAID") throw new ChargePaidDuringCutover(chargeId)
      if (status === "OPEN") throw new Error(`Cobrança ${chargeId} não pôde ser cancelada no provedor antigo`)
    }
  }

  private async notify(profileId: string, summary: LegacyRecurrenceCutoverSummary): Promise<void> {
    const result = await this.deps.notifyMaster(profileId)
    if (result === "failed") throw new Error("Aviso ao master não enviado")
    await this.deps.store.markNotified(profileId)
    if (result === "sent") summary.notified += 1
  }
}
