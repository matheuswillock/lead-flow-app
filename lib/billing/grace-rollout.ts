const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Virada da carência (decisão do dono, 2026-11-30): quem já estava vencido ou perdeu o Member PRO
 * antes desta data ganha 5 dias de carência contados a partir de hoje, até o fim do dia 05/12 em
 * Brasília, e só depois entra em modo somente leitura. Quem vence depois continua com
 * vencimento + 5 dias. A regra só vale com o relógio em 30/11 ou depois; antes disso vale a regra
 * normal. Passado 05/12, `applyGraceRollout` não muda mais nada: contas vencidas antes da virada
 * já estão em leitura e as novas seguem a regra normal.
 */
export const GRACE_ROLLOUT_START = new Date("2026-11-30T03:00:00.000Z"); // 00:00 de 30/11 em Brasília
export const GRACE_ROLLOUT_UNTIL = new Date(GRACE_ROLLOUT_START.getTime() + 6 * DAY_MS); // 00:00 de 06/12 = fim do dia 05/12

export function isGraceRolloutActive(now: Date): boolean {
  return now.getTime() >= GRACE_ROLLOUT_START.getTime();
}

/** A carência vale pelo menos até o fim da virada: o que a regra normal daria, ou o fim do dia 05/12. */
export function applyGraceRollout(graceUntil: Date, now: Date): Date {
  if (!isGraceRolloutActive(now)) return graceUntil;
  return graceUntil.getTime() < GRACE_ROLLOUT_UNTIL.getTime() ? GRACE_ROLLOUT_UNTIL : graceUntil;
}

/** Início do ciclo de aviso: avisos gravados antes da virada não contam para o dedupe. */
export function applyGraceRolloutStart(cycleStart: Date, now: Date): Date {
  if (!isGraceRolloutActive(now)) return cycleStart;
  return cycleStart.getTime() < GRACE_ROLLOUT_START.getTime() ? GRACE_ROLLOUT_START : cycleStart;
}
