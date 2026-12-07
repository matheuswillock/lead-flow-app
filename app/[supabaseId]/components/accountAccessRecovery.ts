import type { AccountAccessDecision, AccountAccessRestrictionReason } from "@/app/api/shared/accountAccessDecision/types"

export type AccessPausedAction = "payment" | "support" | "none"

const PAYMENT_RECOVERY_REASONS: readonly AccountAccessRestrictionReason[] = [
  "past_due",
  "suspended",
  "canceled",
]

const PAYMENT_RECOVERY_BASE_PATH = "/pagamento"
const PAYMENT_RECOVERY_PATH_PATTERN = /^\/pagamento\/[^/]+\/?$/

/**
 * Qual ação a tela de acesso pausado oferece:
 * - payment: o master paga e reativa a conta;
 * - support: banido, ou master sem pagamento possível (assinatura indisponível), fala com o suporte;
 * - none: quem não é master só recebe o aviso.
 */
export function getAccessPausedAction(
  reason: AccountAccessRestrictionReason | undefined,
  isBillingOwner: boolean
): AccessPausedAction {
  if (reason === "banned") return "support"
  if (!isBillingOwner) return "none"
  if (reason && PAYMENT_RECOVERY_REASONS.includes(reason)) return "payment"
  return "support"
}

/** Única rota que o gate libera para a conta pausada: a página de pagamento da própria conta. */
export function isPaymentRecoveryPath(pathname: string | null | undefined): boolean {
  return Boolean(pathname) && PAYMENT_RECOVERY_PATH_PATTERN.test(pathname as string)
}

export function getPaymentRecoveryHref(supabaseId: string): string {
  return `${PAYMENT_RECOVERY_BASE_PATH}/${supabaseId}`
}

/**
 * Painel "Acesso não liberado" oferece pagamento só ao master com cobrança pendente
 * (carência de cobrança ou somente leitura). Sem pendência, a ausência de módulo não é
 * problema de pagamento e o painel continua só com o texto.
 */
export function canOfferPaymentFromBlockedFeature(
  decision: AccountAccessDecision | null | undefined,
  isBillingOwner: boolean
): boolean {
  if (!isBillingOwner || !decision) return false
  if (decision.state === "read_only") return true
  return decision.state === "allowed" && Boolean(decision.billingGraceUntil)
}

const GRACE_DATE_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
})

export type GraceBannerState = { untilLabel: string; isLastDay: boolean }

/**
 * Faixa de carência dentro do app: só o master, só enquanto a assinatura vencida ainda dá acesso
 * completo (`billingGraceUntil`). `isLastDay` é o dia da data limite, no fuso de São Paulo.
 */
export function resolveGraceBanner(
  decision: AccountAccessDecision | null | undefined,
  isBillingOwner: boolean,
  now: Date = new Date()
): GraceBannerState | null {
  if (!isBillingOwner || decision?.state !== "allowed" || !decision.billingGraceUntil) return null
  const until = new Date(decision.billingGraceUntil)
  if (Number.isNaN(until.getTime())) return null

  // O último dia de acesso é o dia do último instante da carência (o fim é 00:00 do dia seguinte).
  const untilLabel = GRACE_DATE_FORMAT.format(new Date(until.getTime() - 1))
  return { untilLabel, isLastDay: untilLabel === GRACE_DATE_FORMAT.format(now) }
}
