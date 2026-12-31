/**
 * Só a requisição mais recente pode escrever no estado. Resposta atrasada de uma consulta antiga
 * (filtro anterior, time anterior, lead anterior) é descartada.
 */
export type LatestRequestGate = {
  /** Abre uma nova requisição e devolve o seu token. */
  begin(): number
  /** Verdadeiro só para o token da requisição aberta por último. */
  isLatest(token: number): boolean
}

export function createLatestRequestGate(): LatestRequestGate {
  let latest = 0
  return {
    begin() {
      latest += 1
      return latest
    },
    isLatest(token) {
      return token === latest
    },
  }
}
