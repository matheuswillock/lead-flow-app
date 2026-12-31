import type { SelfCheckoutCycle, SelfCheckoutCycleOption } from "@/lib/self-checkout/contracts"
import { filterBillableUsers } from "./supportUsers"

/**
 * Usuário adicional da conta: qualquer membro dos times do master além dele (exceto suporte),
 * seja operador, manager ou backoffice do cliente.
 */
export type RenewalBilledUser = { id: string; name: string; email: string; role: string }
type RenewalAccountUser = RenewalBilledUser & { hasBackofficeUser?: boolean }
/** Novo usuário adicional incluído na renovação de planos não anuais. */
export type RenewalAddedUserInput = { name: string; email: string; role: "operator" | "manager" }
/** Time ativo na conta do master. */
export type RenewalAccountTeam = { id: string; name: string }
/** Time cobrado como adicional (todos os times mantidos ou adicionados, exceto o incluído no plano). */
export type RenewalBilledTeam = { id?: string; name: string }

export type RenewalTeamSelection = {
  /** Times existentes que o master mantém; ausente = todos. */
  keptTeamIds?: readonly string[]
  /** Adicionais ativos que o master mantém; ausente = todos dos times mantidos. */
  keptAddonIds?: readonly string[]
  /** Novos times que o master adiciona na renovação. */
  addedTeamNames?: readonly string[]
  /** Novos usuários adicionais incluídos na renovação (ignorados quando há ilimitado). */
  addedUsers?: readonly RenewalAddedUserInput[]
}

export type RenewalActiveFeatureAddon = {
  id: string
  teamId: string
  teamName: string
  featureSlug: string
  label: string
  monthlyPrice: number
}

export type RenewalAccount = {
  /** Usuários da conta além do master (o master é o usuário incluído no plano). */
  extraUsers: RenewalAccountUser[]
  /** Times da conta em ordem de criação; o primeiro mantido/adicionado é o incluído no plano. */
  teams: RenewalAccountTeam[]
  /** Adicionais ativos por time (ex.: WhatsApp Studio), já descontados os isentos. */
  activeAddons?: readonly RenewalActiveFeatureAddon[]
  /** Ilimitado concedido pelo time interno (não pelo plano anual). Member PRO não conta. */
  hasManualUnlimitedUsers: boolean
  /** Master liberado no backoffice para pagar o plano mensal CRM a R$ 69,90 no PIX. */
  hasMonthlyPixOffer?: boolean
  /** Ciclo atual como gravado no perfil (monthly, annual... ou legados em maiúsculas). */
  currentCycle: string | null
  currentDueDate: Date | null
}

/** Valor promocional do plano mensal CRM no PIX para masters liberados no backoffice. */
export const MONTHLY_PIX_OFFER_PRICE = 69.9

export type RenewalCycleQuote = {
  cycle: SelfCheckoutCycle
  label: string
  months: number
  /** Início do novo período: o vencimento antigo (ou hoje, se não houver). */
  periodStart: string
  periodEnd: string
  planPixTotal: number
  planCardTotal: number | null
  maxInstallments: number
  unlimitedUsers: boolean
  /** Usuários adicionais cobrados neste prazo (vazio quando há ilimitado). */
  billedUsers: RenewalBilledUser[]
  /** Todos os usuários adicionais da conta, para o master escolher quem manter. */
  accountUsers: RenewalBilledUser[]
  /** Todos os times ativos da conta, para o master escolher quais manter ou desativar. */
  accountTeams: RenewalAccountTeam[]
  billedTeams: RenewalBilledTeam[]
  extraUserPrice: number
  extraTeamPrice: number
  extraUsersTotal: number
  extraTeamsTotal: number
  billedAddons: RenewalActiveFeatureAddon[]
  addonsTotal: number
  pixTotal: number
  cardTotal: number | null
  /** A conta tem usuários ilimitados hoje e perde ao renovar neste prazo. */
  losesUnlimitedUsers: boolean
}

const roundMoney = (value: number) => Math.round(value * 100) / 100
const ANNUAL_CYCLES = new Set(["annual", "yearly"])

export function isAnnualRenewalCycle(cycle: string | null | undefined): boolean {
  return ANNUAL_CYCLES.has(cycle?.trim().toLowerCase() ?? "")
}

export function currentlyHasUnlimitedUsers(account: Pick<RenewalAccount, "hasManualUnlimitedUsers" | "currentCycle">): boolean {
  return account.hasManualUnlimitedUsers || isAnnualRenewalCycle(account.currentCycle)
}

function toPublicRenewalUser(user: RenewalAccountUser): RenewalBilledUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role }
}

/** Soma meses no calendário, preservando o dia (31/01 + 1 mês = 28/02 ou 29/02). */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime())
  const day = result.getUTCDate()
  result.setUTCDate(1)
  result.setUTCMonth(result.getUTCMonth() + months)
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate()
  result.setUTCDate(Math.min(day, lastDay))
  return result
}

/**
 * Período comprado: começa no vencimento antigo, para quem paga atrasado não ganhar dias. Se esse
 * período já terminou na data do pagamento (atraso maior que o prazo pago), ou se não há vencimento,
 * começa no pagamento: ninguém paga por um período que já acabou.
 */
function resolvePaidPeriod(currentDueDate: Date | null, months: number, paidAt: Date): { start: Date; end: Date } {
  if (currentDueDate) {
    const end = addMonths(currentDueDate, months)
    if (end > paidAt) return { start: currentDueDate, end }
  }
  return { start: paidAt, end: addMonths(paidAt, months) }
}

/**
 * Cotação da renovação para um prazo: mesmos preços do checkout (plano + usuários adicionais pelo
 * valor mensal x meses + times com preço único pelo período). O anual e o ilimitado concedido pelo time interno não cobram usuários.
 * O novo período segue `resolvePaidPeriod`, a mesma regra aplicada na confirmação do pagamento.
 */
export function quoteRenewalCycle(
  option: SelfCheckoutCycleOption,
  account: RenewalAccount,
  now: Date,
  /** Usuários que o master mantém; ausente = todos. Sem efeito quando o prazo tem ilimitado. */
  keptUserIds?: readonly string[],
  /** Times mantidos e novos times adicionados na renovação. */
  teamSelection?: RenewalTeamSelection,
): RenewalCycleQuote {
  const unlimitedUsers = option.cycle === "annual" || account.hasManualUnlimitedUsers
  const kept = keptUserIds ? new Set(keptUserIds) : null
  const accountUsers = filterBillableUsers(account.extraUsers).map(toPublicRenewalUser)
  const keptBilledUsers = unlimitedUsers ? [] : accountUsers.filter((user) => !kept || kept.has(user.id))
  const addedBilledUsers: RenewalBilledUser[] = unlimitedUsers
    ? []
    : (teamSelection?.addedUsers ?? []).map((user, index) => ({
        id: `new-user-${index}`,
        name: user.name,
        email: user.email,
        role: user.role,
      }))
  const billedUsers = [...keptBilledUsers, ...addedBilledUsers]

  const keptTeamsSet = teamSelection?.keptTeamIds ? new Set(teamSelection.keptTeamIds) : null
  const keptTeams = account.teams.filter((team) => !keptTeamsSet || keptTeamsSet.has(team.id))
  const keptTeamIdsSet = new Set(keptTeams.map((team) => team.id))
  const addedTeams: RenewalBilledTeam[] = (teamSelection?.addedTeamNames ?? []).map((name) => ({ name }))
  const billedTeams: RenewalBilledTeam[] = [...keptTeams, ...addedTeams].slice(1)

  const keptAddonIdsSet = teamSelection?.keptAddonIds ? new Set(teamSelection.keptAddonIds) : null
  const billedAddons = (account.activeAddons ?? []).filter(
    (addon) => keptTeamIdsSet.has(addon.teamId) && (!keptAddonIdsSet || keptAddonIdsSet.has(addon.id)),
  )

  const extraUserPrice = option.extraUserMonthlyPrice ?? 0
  const extraTeamPrice = option.extraTeamMonthlyPrice ?? 0
  // Usuário adicional: valor mensal x meses do prazo. Time continua com valor único do período.
  const extraUsersTotal = roundMoney(billedUsers.length * extraUserPrice * option.months)
  const extraTeamsTotal = roundMoney(billedTeams.length * extraTeamPrice)
  const addonsTotal = roundMoney(
    billedAddons.reduce((sum, addon) => sum + addon.monthlyPrice * option.months, 0),
  )
  const extras = roundMoney(extraUsersTotal + extraTeamsTotal + addonsTotal)
  const period = resolvePaidPeriod(account.currentDueDate, option.months, now)
  const planCardTotal = option.creditCardTotal ?? null

  return {
    cycle: option.cycle,
    label: option.label,
    months: option.months,
    periodStart: period.start.toISOString(),
    periodEnd: period.end.toISOString(),
    planPixTotal: option.pixTotal,
    planCardTotal,
    maxInstallments: Math.max(1, Math.min(option.maxInstallments ?? 1, option.months)),
    unlimitedUsers,
    billedUsers,
    accountUsers,
    accountTeams: account.teams,
    billedTeams,
    extraUserPrice,
    extraTeamPrice,
    extraUsersTotal,
    extraTeamsTotal,
    billedAddons,
    addonsTotal,
    pixTotal: roundMoney(option.pixTotal + extras),
    cardTotal: planCardTotal == null ? null : roundMoney(planCardTotal + extras),
    losesUnlimitedUsers: currentlyHasUnlimitedUsers(account) && !unlimitedUsers,
  }
}

/**
 * Quem sai da conta ao confirmar a renovação: os usuários adicionais que o master não manteve.
 * Prazo com ilimitado não revoga ninguém (todos seguem sem custo), e usuários de suporte nunca são revogados.
 */
export function resolveRevokedUserIds(
  quote: Pick<RenewalCycleQuote, "unlimitedUsers">,
  account: Pick<RenewalAccount, "extraUsers">,
  keptUserIds: readonly string[] | undefined,
): string[] {
  if (quote.unlimitedUsers || !keptUserIds) return []
  const kept = new Set(keptUserIds)
  return filterBillableUsers(account.extraUsers)
    .filter((user) => !kept.has(user.id))
    .map((user) => user.id)
}

/**
 * Times desativados ao confirmar a renovação: os times ativos que o master não manteve.
 */
export function resolveRevokedTeamIds(
  account: Pick<RenewalAccount, "teams">,
  keptTeamIds: readonly string[] | undefined,
): string[] {
  if (!keptTeamIds) return []
  const kept = new Set(keptTeamIds)
  return account.teams.filter((team) => !kept.has(team.id)).map((team) => team.id)
}

/**
 * Time ativo de quem foi revogado: se o ativo era da conta que revogou, passa para o primeiro
 * time que sobrou (de outra conta); sem nenhum, fica sem time ativo. Senão, não muda.
 */
export function resolveActiveTeamAfterRevoke(input: {
  activeTeamId: string | null
  revokedTeamIds: readonly string[]
  remainingTeamIds: readonly string[]
}): string | null {
  if (!input.activeTeamId || !input.revokedTeamIds.includes(input.activeTeamId)) return input.activeTeamId
  return input.remainingTeamIds.find((teamId) => !input.revokedTeamIds.includes(teamId)) ?? null
}

const CYCLE_MONTHS: Readonly<Record<SelfCheckoutCycle, number>> = {
  monthly: 1,
  quarterly: 3,
  quadrimester: 4,
  semiannual: 6,
  annual: 12,
}

function isRenewalCycle(cycle: string): cycle is SelfCheckoutCycle {
  return Object.prototype.hasOwnProperty.call(CYCLE_MONTHS, cycle)
}

/**
 * Vencimento depois do pagamento: fim do período comprado (`resolvePaidPeriod`). Regularizações
 * antigas, sem prazo gravado ("one-time"), mantêm a regra anterior de 30 dias a partir do pagamento.
 */
export function resolveRenewedPeriod(input: { cycle: string; currentDueDate: Date | null; now: Date }): {
  nextDueDate: Date
  cycle: SelfCheckoutCycle | null
} {
  if (!isRenewalCycle(input.cycle)) {
    return { nextDueDate: new Date(input.now.getTime() + 30 * 24 * 60 * 60 * 1000), cycle: null }
  }
  return {
    nextDueDate: resolvePaidPeriod(input.currentDueDate, CYCLE_MONTHS[input.cycle], input.now).end,
    cycle: input.cycle,
  }
}

/**
 * Aplica o preço mensal de R$ 69,90 exclusivamente no PIX quando o master foi liberado no backoffice.
 * O cartão de crédito mantém o preço original do catálogo; se o prazo mensal não estiver no catálogo,
 * ele é incluído apenas para pagamento via PIX preservando os preços de usuários e times adicionais.
 */
export function applyMonthlyPixOffer(
  options: readonly SelfCheckoutCycleOption[],
  account: Pick<RenewalAccount, "hasMonthlyPixOffer">,
): SelfCheckoutCycleOption[] {
  if (!account.hasMonthlyPixOffer) return [...options]

  const existingMonthly = options.find((option) => option.cycle === "monthly")
  if (existingMonthly) {
    return options.map((option) =>
      option.cycle === "monthly"
        ? {
            ...option,
            pixTotal: MONTHLY_PIX_OFFER_PRICE,
            monthlyEquivalent: MONTHLY_PIX_OFFER_PRICE,
          }
        : option,
    )
  }

  const fallbackExtraUserPrice = options.find((option) => option.extraUserMonthlyPrice != null)?.extraUserMonthlyPrice
  const fallbackExtraTeamPrice = options.find((option) => option.extraTeamMonthlyPrice != null)?.extraTeamMonthlyPrice

  const syntheticMonthly: SelfCheckoutCycleOption = {
    cycle: "monthly",
    label: "Mensal",
    months: 1,
    pixTotal: MONTHLY_PIX_OFFER_PRICE,
    monthlyEquivalent: MONTHLY_PIX_OFFER_PRICE,
    ...(fallbackExtraUserPrice != null ? { extraUserMonthlyPrice: fallbackExtraUserPrice } : {}),
    ...(fallbackExtraTeamPrice != null ? { extraTeamMonthlyPrice: fallbackExtraTeamPrice } : {}),
  }

  return [syntheticMonthly, ...options]
}

export function quoteRenewal(options: SelfCheckoutCycleOption[], account: RenewalAccount, now: Date): RenewalCycleQuote[] {
  return applyMonthlyPixOffer(options, account).map((option) => quoteRenewalCycle(option, account, now))
}
