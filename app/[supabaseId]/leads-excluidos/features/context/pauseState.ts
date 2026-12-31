/**
 * Pausa de exclusões do time. Puro: recebe o instante atual, então o timer e os testes usam a mesma regra.
 */

/** Pausa vale enquanto `now` for anterior ao horário de liberação. */
export function isPauseActive(untilIso: string | null, nowMs: number): boolean {
  if (!untilIso) return false
  return Date.parse(untilIso) > nowMs
}

/** Tempo até a liberação, nunca negativo. */
export function msUntilPauseEnds(untilIso: string, nowMs: number): number {
  return Math.max(0, Date.parse(untilIso) - nowMs)
}

/** Entre duas pausas conhecidas (lista e resposta 429), fica a que termina mais tarde. */
export function latestPause(a: string | null, b: string | null): string | null {
  if (!a) return b
  if (!b) return a
  return Date.parse(a) >= Date.parse(b) ? a : b
}
