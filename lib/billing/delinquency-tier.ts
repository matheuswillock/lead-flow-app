// 20 — Assinaturas — Backend E9. Predicados puros da carência de inadimplência, consumidos pelo
// e-mail da carência (OverdueReminderUseCase). Não decidem acesso real — quem decide isso é
// AccountAccessDecisionService/FeatureAccessService, via a janela de carência
// (BILLING_GRACE_DAYS, billingGraceWindow.ts).

import { applyGraceRollout } from "./grace-rollout";

const DAY_MS = 24 * 60 * 60 * 1000;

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
 * Fim da carência de quem está `past_due`: vencimento + 5 dias, ao menos até o fim da virada de
 * 30/11 (`applyGraceRollout`). Mesma conta de `resolveBillingGraceUntil`, que não pode ser
 * importada aqui (camada de API); os testes travam as duas iguais.
 */
export function resolveGraceEnd(dueDate: Date, now: Date): Date {
  return applyGraceRollout(new Date(dueDate.getTime() + DELINQUENCY_CRM_ONLY_AFTER_DAYS * DAY_MS), now);
}

/**
 * Quantos dias inteiros ainda restam na carência (0 = último dia, últimas 24h). Fora da carência, null.
 */
export function resolveGraceRemainingDays(input: GraceNoticeInput): number | null {
  if (input.hasPermanentSubscription === true) return null;
  if (input.subscriptionStatus !== "past_due" || !input.subscriptionNextDueDate) return null;

  const now = input.now ?? new Date();
  if (daysSince(input.subscriptionNextDueDate, now) < 0) return null;

  const remainingMs = resolveGraceEnd(input.subscriptionNextDueDate, now).getTime() - now.getTime();
  if (remainingMs <= 0) return null;
  if (remainingMs <= DAY_MS) return 0;
  return Math.floor(remainingMs / DAY_MS);
}

/**
 * Qual aviso vale agora para quem está na carência: o do início/contagem regressiva ou o do
 * último dia (as últimas 24 horas antes de virar somente leitura). Fora da carência, nenhum.
 */
export function resolveGraceNotice(input: GraceNoticeInput): GraceNotice | null {
  const remainingDays = resolveGraceRemainingDays(input);
  if (remainingDays === null) return null;
  return remainingDays === 0 ? "grace_last_day" : "grace_started";
}
