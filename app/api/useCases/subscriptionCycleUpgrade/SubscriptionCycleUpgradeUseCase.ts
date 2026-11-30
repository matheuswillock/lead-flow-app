import { Output } from "@/lib/output"
import { normalizeRenewalCycle } from "@/lib/payment-provider/renewal-cycle"
import type { SelfCheckoutCycleOption } from "@/lib/self-checkout/contracts"
import { calculateCycleUpgradeCharge, isCycleUpgrade, isKnownCycle } from "@/app/api/shared/billing/cycleUpgrade"
import { quoteRenewal } from "@/app/api/shared/billing/renewalQuote"
import type {
  CycleUpgradeAccount,
  ISubscriptionCycleUpgradeRepository,
} from "@/app/api/infra/data/repositories/subscriptionCycleUpgrade/ISubscriptionCycleUpgradeRepository"

export const CYCLE_UPGRADE_MASTER_ONLY_MESSAGE = "Apenas o master pode fazer upgrade da assinatura"
export const CYCLE_UPGRADE_UNAVAILABLE_MESSAGE = "Este prazo não está disponível para upgrade"

/** Menor cobrança que o provedor aceita (R$ 1,00). */
const MIN_CHARGE = 1

export type CycleUpgradeOption = {
  cycle: string
  label: string
  months: number
  /** Total do prazo novo (plano mais adicionais), no PIX. */
  newTotal: number
  /** Crédito dos dias não usados do prazo atual. */
  credit: number
  /** Valor a pagar agora. */
  amountDue: number
  /** Novo vencimento: o prazo novo começa na confirmação do pagamento. */
  newDueDate: string
}

export type CycleUpgradeOptions = {
  currentCycle: string | null
  currentCycleLabel: string | null
  options: CycleUpgradeOption[]
}

type Deps = {
  repository: ISubscriptionCycleUpgradeRepository
  loadCycleOptions: () => Promise<SelfCheckoutCycleOption[]>
  checkoutUrl: (pendingActionId: string) => string
  now?: () => Date
}

/**
 * Upgrade de prazo da assinatura pelo master (D28): só prazo mais longo, nunca menor. O servidor
 * recalcula valor e vencimento; o navegador só envia o prazo escolhido. A cobrança é uma ação
 * pendente paga pelo checkout de add-on, e o prazo só muda quando o pagamento é confirmado.
 */
export class SubscriptionCycleUpgradeUseCase {
  constructor(private readonly deps: Deps) {}

  private now(): Date {
    return this.deps.now ? this.deps.now() : new Date()
  }

  private async resolveOptions(account: CycleUpgradeAccount): Promise<CycleUpgradeOptions> {
    const currentCycle = normalizeRenewalCycle(account.currentCycle)
    const none: CycleUpgradeOptions = { currentCycle, currentCycleLabel: null, options: [] }
    if (account.hasPermanentSubscription || account.subscriptionStatus !== "active") return none
    if (!isKnownCycle(currentCycle)) return none

    const now = this.now()
    const quotes = quoteRenewal(await this.deps.loadCycleOptions(), account, now)
    const current = quotes.find((quote) => quote.cycle === currentCycle)
    if (!current) return none

    const options: CycleUpgradeOption[] = []
    for (const quote of quotes) {
      if (!isCycleUpgrade(currentCycle, quote.cycle)) continue
      const charge = calculateCycleUpgradeCharge({
        currentCycle,
        currentCycleTotal: current.pixTotal,
        currentDueDate: account.currentDueDate,
        targetMonths: quote.months,
        targetTotal: quote.pixTotal,
        now,
      })
      if (!charge || charge.amountDue < MIN_CHARGE) continue
      options.push({
        cycle: quote.cycle,
        label: quote.label,
        months: quote.months,
        newTotal: quote.pixTotal,
        credit: charge.credit,
        amountDue: charge.amountDue,
        newDueDate: charge.newDueDate.toISOString(),
      })
    }
    return { currentCycle, currentCycleLabel: current.label, options }
  }

  async getOptions(supabaseId: string): Promise<Output> {
    try {
      const account = await this.deps.repository.findAccount(supabaseId)
      if (!account) return new Output(false, [], [CYCLE_UPGRADE_MASTER_ONLY_MESSAGE], "forbidden")
      return new Output(true, [], [], await this.resolveOptions(account))
    } catch (error) {
      console.error("[SubscriptionCycleUpgradeUseCase][getOptions]", error)
      return new Output(false, [], ["Erro ao consultar as opções de upgrade"], null)
    }
  }

  async createUpgrade(input: { supabaseId: string; cycle: string }): Promise<Output> {
    try {
      const account = await this.deps.repository.findAccount(input.supabaseId)
      if (!account) return new Output(false, [], [CYCLE_UPGRADE_MASTER_ONLY_MESSAGE], "forbidden")

      const resolved = await this.resolveOptions(account)
      // Recalculado aqui: downgrade, mesmo prazo ou prazo sem preço nunca viram cobrança.
      const option = resolved.options.find((item) => item.cycle === input.cycle)
      if (!option) return new Output(false, [], [CYCLE_UPGRADE_UNAVAILABLE_MESSAGE], "unavailable")

      await this.deps.repository.cancelOpenUpgrades(account.accountId)
      const created = await this.deps.repository.createUpgradeAction({
        masterId: account.accountId,
        payload: {
          addonType: "user",
          addonLabel: "Upgrade de prazo",
          addonDetail: `${resolved.currentCycleLabel ?? ""} para ${option.label}`.trim(),
          billingType: "PIX",
          currentCycle: resolved.currentCycle,
          // Base do valor cobrado: a aplicação só vale se prazo e vencimento seguem iguais ao pagar.
          currentDueDate: account.currentDueDate?.toISOString() ?? null,
          targetCycle: option.cycle,
          targetMonths: option.months,
          credit: option.credit,
          billingDelta: option.amountDue,
          monthlyPrice: option.amountDue,
          totalCharge: option.amountDue,
          remainingMonths: 1,
          maxInstallments: 1,
          requestedByProfileId: account.accountId,
        },
      })

      return new Output(true, ["Checkout do upgrade criado"], [], {
        pendingActionId: created.id,
        checkoutUrl: this.deps.checkoutUrl(created.id),
        amount: option.amountDue,
      })
    } catch (error) {
      console.error("[SubscriptionCycleUpgradeUseCase][createUpgrade]", error)
      return new Output(false, [], ["Erro ao criar o upgrade da assinatura"], null)
    }
  }
}
