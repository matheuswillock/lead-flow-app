import type { DeletedLeadsFilters } from "./deletedLeadUrlFilters"

/**
 * Filtros pedidos pela tela e ainda não refletidos na URL.
 *
 * A URL é a fonte da verdade, mas o `router.replace` é assíncrono: uma segunda troca feita antes
 * da primeira chegar à URL partiria dos filtros antigos e apagaria a primeira. Por isso guardamos
 * o último pedido e as chaves (query string) dos pedidos que a URL ainda não mostrou.
 */
export type RequestedDeletedLeadsFilters = {
  filters: DeletedLeadsFilters
  /** Chaves dos pedidos em voo, na ordem em que foram feitos. */
  pendingKeys: readonly string[]
}

/** Registra um pedido novo: ele passa a ser a base das próximas trocas. */
export function requestDeletedLeadsFilters(
  current: RequestedDeletedLeadsFilters | null,
  next: DeletedLeadsFilters,
  nextKey: string,
): RequestedDeletedLeadsFilters {
  return { filters: next, pendingKeys: [...(current?.pendingKeys ?? []), nextKey] }
}

/**
 * Sincroniza com a URL que acabou de mudar.
 * - Chave de um pedido em voo: a URL alcançou aquele pedido; os anteriores já foram superados.
 * - Chave que não é de pedido nenhum (voltar/avançar, link, outra aba): a URL manda e não há pedido em voo.
 */
export function syncRequestedDeletedLeadsFilters(
  current: RequestedDeletedLeadsFilters | null,
  urlKey: string,
): RequestedDeletedLeadsFilters | null {
  if (!current) return null
  const reached = current.pendingKeys.indexOf(urlKey)
  if (reached === -1) return null
  const pendingKeys = current.pendingKeys.slice(reached + 1)
  return pendingKeys.length > 0 ? { filters: current.filters, pendingKeys } : null
}

/** Filtros que a tela deve mostrar agora: o último pedido enquanto a URL o está alcançando, senão a URL. */
export function effectiveDeletedLeadsFilters(
  urlFilters: DeletedLeadsFilters,
  requested: RequestedDeletedLeadsFilters | null,
  urlKey: string,
): DeletedLeadsFilters {
  return requested && requested.pendingKeys.includes(urlKey) ? requested.filters : urlFilters
}
