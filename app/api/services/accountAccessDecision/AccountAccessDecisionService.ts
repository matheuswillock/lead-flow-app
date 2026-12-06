import type {
  AccountAccessDecision,
  AccountAccessRecord,
} from "@/app/api/shared/accountAccessDecision/types"
import {
  resolveBillingGraceUntil as resolveDueDateGraceUntil,
  resolveMemberProLossGraceUntil,
} from "@/app/api/shared/billing/billingGraceWindow"
import { isDueDateBeforeTodayInSaoPaulo } from "@/lib/billing/due-date"
import type { IAccountAccessDecisionService } from "./IAccountAccessDecisionService"

const ALLOWED_SUBSCRIPTION_STATUSES = new Set(["active", "trial"])
const RESTRICTED_SUBSCRIPTION_STATUSES = new Set(["past_due", "suspended", "canceled"])

function resolveBillingGraceUntil(account: AccountAccessRecord, now: Date): Date | null {
  // A data de uma concessão só vale com a concessão marcada como ativa; uma data
  // residual sem `temporaryAccessGranted` nunca pode liberar acesso.
  if (account.temporaryAccessGranted === true && account.temporaryAccessUntil) {
    return account.temporaryAccessUntil
  }
  return resolveDueDateGraceUntil(
    {
      subscriptionStatus: account.subscriptionStatus,
      subscriptionNextDueDate: account.subscriptionNextDueDate ?? null,
    },
    now
  )
}

function resolveMemberProLossGrace(
  account: AccountAccessRecord,
  hasValidPaidSubscription: boolean,
  now: Date
): Date | null {
  if (!account.memberProBlocked || hasValidPaidSubscription) return null
  if (account.subscriptionStatus === "canceled" || account.subscriptionStatus === "suspended") return null
  const expiresAt = account.memberProAccessExpiresAt
  if (!expiresAt || expiresAt.getTime() > now.getTime()) return null
  return resolveMemberProLossGraceUntil(expiresAt, now)
}

/** Dentro da carência: acesso completo com aviso do prazo. Passada a carência: somente leitura. */
function decideGracePeriod(graceUntil: Date, now: Date): AccountAccessDecision {
  const temporaryAccessUntil = graceUntil.toISOString()
  if (graceUntil.getTime() > now.getTime()) {
    return {
      state: "allowed",
      temporaryAccessGranted: true,
      temporaryAccessUntil,
      billingGraceUntil: temporaryAccessUntil,
    }
  }
  return { state: "read_only", reason: "past_due", temporaryAccessUntil }
}

export class AccountAccessDecisionService implements IAccountAccessDecisionService {
  decide(account: AccountAccessRecord, now = new Date()): AccountAccessDecision {
    if (account.isBanned) {
      return { state: "restricted", reason: "banned" }
    }

    if (account.hasPermanentSubscription) {
      return { state: "allowed" }
    }

    if (account.annualSubscriptionActive) {
      return { state: "allowed" }
    }

    if (account.memberProActive) {
      return { state: "allowed" }
    }

    if (account.temporaryAccessGranted && account.temporaryAccessUntil === null) {
      return { state: "allowed", temporaryAccessGranted: true, temporaryAccessUntil: null }
    }

    const dueDateIsPast =
      account.subscriptionNextDueDate != null && isDueDateBeforeTodayInSaoPaulo(account.subscriptionNextDueDate, now)
    const hasValidPaidSubscription =
      ALLOWED_SUBSCRIPTION_STATUSES.has(account.subscriptionStatus ?? "") && !dueDateIsPast

    const billingGraceUntil = resolveBillingGraceUntil(account, now)
    const memberProLossGraceUntil = resolveMemberProLossGrace(account, hasValidPaidSubscription, now)

    if (billingGraceUntil) {
      const effectiveGraceUntil =
        memberProLossGraceUntil && memberProLossGraceUntil.getTime() > billingGraceUntil.getTime()
          ? memberProLossGraceUntil
          : billingGraceUntil
      const temporaryAccessUntil = effectiveGraceUntil.toISOString()
      if (effectiveGraceUntil.getTime() > now.getTime()) {
        // Carência de cobrança (não uma concessão operacional): a tela avisa o vencimento.
        const fromOperationalGrant =
          account.temporaryAccessGranted === true && effectiveGraceUntil.getTime() === billingGraceUntil.getTime()
        const isBillingGrace =
          !fromOperationalGrant && (account.subscriptionStatus === "past_due" || memberProLossGraceUntil !== null)
        return {
          state: "allowed",
          temporaryAccessGranted: true,
          temporaryAccessUntil,
          ...(isBillingGrace ? { billingGraceUntil: temporaryAccessUntil } : {}),
        }
      }
      // Somente past_due degrada para leitura; uma concessão expirada não transforma
      // suspended/canceled em read_only: elas seguem para as regras restritivas abaixo.
      // Sem corte fixo de dias: a leitura dura enquanto a conta continuar past_due;
      // a transição para suspended/canceled é decidida pelo motor de assinatura.
      if (account.subscriptionStatus === "past_due") {
        return { state: "read_only", reason: "past_due", temporaryAccessUntil }
      }
    }

    // Assinatura suspensa: somente leitura direto, sem carência (decisão do dono, 2026-12-01).
    // Cancelada e conta banida continuam em acesso pausado.
    if (account.subscriptionStatus === "suspended") {
      return { state: "read_only", reason: "suspended" }
    }

    // Perdeu o Member PRO sem assinatura paga em dia: mesma regra do atraso (carência de 5 dias e
    // depois somente leitura). "Perdeu" é Member PRO que de fato expirou: um que ainda não começou
    // ou sem data de expiração nunca concedeu acesso e segue restrito. Assinatura cancelada também
    // segue restrita (suspensa já saiu acima, em somente leitura).
    if (account.memberProBlocked && !hasValidPaidSubscription) {
      if (!memberProLossGraceUntil) {
        return { state: "restricted", reason: "past_due" }
      }
      return decideGracePeriod(memberProLossGraceUntil, now)
    }

    // Assinatura ativa com vencimento já passado que a rotina de atraso ainda não marcou como
    // `past_due`: trata como atraso (mesma carência), em vez de pausar a conta.
    if (dueDateIsPast && ALLOWED_SUBSCRIPTION_STATUSES.has(account.subscriptionStatus ?? "")) {
      const graceUntil = resolveDueDateGraceUntil(
        { subscriptionStatus: "past_due", subscriptionNextDueDate: account.subscriptionNextDueDate ?? null },
        now
      )
      if (graceUntil) return decideGracePeriod(graceUntil, now)
    }

    if (ALLOWED_SUBSCRIPTION_STATUSES.has(account.subscriptionStatus ?? "")) {
      return { state: "allowed" }
    }

    if (RESTRICTED_SUBSCRIPTION_STATUSES.has(account.subscriptionStatus ?? "")) {
      return {
        state: "restricted",
        reason: account.subscriptionStatus as "past_due" | "suspended" | "canceled",
      }
    }

    return { state: "restricted", reason: "subscription_unavailable" }
  }
}
