import { GRACE_ROLLOUT_UNTIL, applyGraceRollout, isGraceRolloutActive } from "@/lib/billing/grace-rollout"

const DAY_MS = 24 * 60 * 60 * 1000

/** Dias de carência após o vencimento antes de `past_due` degradar para somente leitura. */
export const BILLING_GRACE_DAYS = 5

/**
 * Janela de carência de cobrança (vencimento + BILLING_GRACE_DAYS), só para status `past_due`.
 * Única fonte de verdade para essa janela — compartilhada entre AccountAccessDecisionService
 * (banner "regularize até"), FeatureAccessService e o backoffice para as leituras nunca divergirem
 * sobre até quando o acesso continua liberado.
 *
 * Virada de 2026-11-30 (`applyGraceRollout`): quem já estava vencido ganha a carência até o fim
 * do dia 05/12. `past_due` sem data de vencimento conhecida segue a mesma data a partir da virada:
 * sem evidência do atraso a conta não é pausada, e depois dela vira leitura como as demais.
 */
export function resolveBillingGraceUntil(
  input: {
    subscriptionStatus: string | null | undefined
    subscriptionNextDueDate: Date | null | undefined
  },
  now: Date = new Date()
): Date | null {
  if (input.subscriptionStatus !== "past_due") return null
  if (!input.subscriptionNextDueDate) return isGraceRolloutActive(now) ? GRACE_ROLLOUT_UNTIL : null
  return applyGraceRollout(new Date(input.subscriptionNextDueDate.getTime() + BILLING_GRACE_DAYS * DAY_MS), now)
}

/**
 * Carência de quem perdeu o Member PRO: mesma regra do atraso (5 dias depois da expiração, ao
 * menos até o fim da virada). Só vale para Member PRO que de fato expirou: quem chama confere que
 * a expiração já passou (um que não começou ou sem data nunca concedeu acesso). Depois da carência
 * a conta fica em somente leitura, nunca em acesso pausado.
 */
export function resolveMemberProLossGraceUntil(accessExpiresAt: Date, now: Date = new Date()): Date {
  return applyGraceRollout(new Date(accessExpiresAt.getTime() + BILLING_GRACE_DAYS * DAY_MS), now)
}
