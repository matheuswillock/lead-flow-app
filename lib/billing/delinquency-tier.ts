// 20 — Assinaturas — Backend E9. Predicados puros da carência de inadimplência, consumidos pelo
// e-mail da carência (OverdueReminderUseCase). Não decidem acesso real — quem decide isso é
// AccountAccessDecisionService/FeatureAccessService, via a janela de carência
// (BILLING_GRACE_DAYS, billingGraceWindow.ts).

/** Dias de atraso a partir dos quais a conta deixa a carência e entra em modo somente leitura. */
export const DELINQUENCY_CRM_ONLY_AFTER_DAYS = 5;

/**
 * Vencimento efetivo. A data de vencimento existe em dois lugares (`Profile` e
 * `ProfileSubscription`) e o webhook do Asaas (`processAsaasWebhookEvent.ts`,
 * SUBSCRIPTION_UPDATED) atualiza só o `Profile`. Decisão da Nathiele (11/11/2026): o
 * atraso é **sempre contado a partir da data mais antiga** das duas. Se só uma
 * existe, vale ela; sem nenhuma, não há como medir atraso (null, sem punição).
 * Todo cálculo de carência, somente leitura e pausa deve usar esta função.
 */
export function resolveEffectiveNextDueDate(
  subscriptionDate: Date | null | undefined,
  profileDate: Date | null | undefined,
): Date | null {
  if (!subscriptionDate) return profileDate ?? null;
  if (!profileDate) return subscriptionDate;
  return profileDate.getTime() < subscriptionDate.getTime() ? profileDate : subscriptionDate;
}

function daysSince(reference: Date, now: Date): number {
  const diffMs = now.getTime() - reference.getTime();
  return Math.floor(diffMs / (24 * 60 * 60 * 1000));
}

/**
 * Avisos da carência (vencimento até o dia anterior ao modo somente leitura). Não são degraus de
 * acesso: o acesso continua completo, o aviso só lembra o master de renovar antes de perdê-lo.
 */
export type GraceNotice = "grace_started" | "grace_last_day";

export type GraceNoticeInput = {
  subscriptionStatus: string | null | undefined;
  subscriptionNextDueDate: Date | null | undefined;
  hasPermanentSubscription?: boolean;
  now?: Date;
};

/**
 * Qual aviso vale hoje para quem está na carência: o do início (dias 0 a 3 de atraso) ou o do
 * último dia (dia 4, antes de virar somente leitura no dia 5). Fora da carência, nenhum.
 */
export function resolveGraceNotice(input: GraceNoticeInput): GraceNotice | null {
  if (input.hasPermanentSubscription === true) return null;
  if (input.subscriptionStatus !== "past_due" || !input.subscriptionNextDueDate) return null;

  const daysLate = daysSince(input.subscriptionNextDueDate, input.now ?? new Date());
  if (daysLate < 0 || daysLate >= DELINQUENCY_CRM_ONLY_AFTER_DAYS) return null;
  return daysLate === DELINQUENCY_CRM_ONLY_AFTER_DAYS - 1 ? "grace_last_day" : "grace_started";
}
