const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Virada da carência (decisão do dono, ajustada em 2026-12-06): quem já estava vencido ou perdeu o
 * Member PRO antes desta data ganha carência até o fim do dia 09/12 em Brasília, e só depois entra
 * em modo somente leitura. Quem vence depois continua com vencimento + 5 dias. A regra só vale com
 * o relógio em 06/12 ou depois; antes disso vale a regra normal. Passado 09/12, `applyGraceRollout`
 * não muda mais nada: contas vencidas antes da virada já estão em leitura e as novas seguem a
 * regra normal.
 */
export const GRACE_ROLLOUT_START = new Date("2026-12-06T03:00:00.000Z"); // 00:00 de 06/12 em Brasília
export const GRACE_ROLLOUT_UNTIL = new Date(GRACE_ROLLOUT_START.getTime() + 4 * DAY_MS); // 00:00 de 10/12 = fim do dia 09/12

export function isGraceRolloutActive(now: Date): boolean {
  return now.getTime() >= GRACE_ROLLOUT_START.getTime();
}

/** A carência vale pelo menos até o fim da virada: o que a regra normal daria, ou o fim do dia 09/12. */
export function applyGraceRollout(graceUntil: Date, now: Date): Date {
  if (!isGraceRolloutActive(now)) return graceUntil;
  return graceUntil.getTime() < GRACE_ROLLOUT_UNTIL.getTime() ? GRACE_ROLLOUT_UNTIL : graceUntil;
}

/** Início do ciclo de aviso: avisos gravados antes da virada não contam para o dedupe. */
export function applyGraceRolloutStart(cycleStart: Date, now: Date): Date {
  if (!isGraceRolloutActive(now)) return cycleStart;
  return cycleStart.getTime() < GRACE_ROLLOUT_START.getTime() ? GRACE_ROLLOUT_START : cycleStart;
}
