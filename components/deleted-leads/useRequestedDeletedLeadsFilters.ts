"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  DEFAULT_DELETED_LEADS_FILTERS,
  changeDeletedLeadsFilter,
  serializeDeletedLeadsFilters,
  type DeletedLeadsFilters,
} from "./deletedLeadUrlFilters"
import {
  effectiveDeletedLeadsFilters,
  requestDeletedLeadsFilters,
  syncRequestedDeletedLeadsFilters,
  type RequestedDeletedLeadsFilters,
} from "./deletedLeadRequestedFilters"

type Options = {
  /** Filtros lidos da URL. */
  urlFilters: DeletedLeadsFilters
  /** Query string dos filtros da URL (chave de comparação). */
  urlKey: string
  /** Escreve a URL com os filtros pedidos (router.replace). */
  replaceUrl: (filters: DeletedLeadsFilters) => void
}

/**
 * Trocas de filtro da lixeira sobre a URL, sem perder uma troca feita antes da anterior chegar à URL.
 * Compartilhado pela tela do time e pela do backoffice.
 */
export function useRequestedDeletedLeadsFilters({ urlFilters, urlKey, replaceUrl }: Options) {
  const [requested, setRequested] = useState<RequestedDeletedLeadsFilters | null>(null)
  const requestedRef = useRef<RequestedDeletedLeadsFilters | null>(null)

  const commit = useCallback((next: RequestedDeletedLeadsFilters | null) => {
    requestedRef.current = next
    setRequested(next)
  }, [])

  // Cada mudança da URL confirma (ou descarta, se veio de fora) os pedidos em voo.
  useEffect(() => {
    commit(syncRequestedDeletedLeadsFilters(requestedRef.current, urlKey))
  }, [urlKey, commit])

  const filters = useMemo(
    () => effectiveDeletedLeadsFilters(urlFilters, requested, urlKey),
    [urlFilters, requested, urlKey],
  )

  /** Base de qualquer troca: o último pedido, ou a URL quando nada está em voo. */
  const latestFilters = useCallback(() => requestedRef.current?.filters ?? urlFilters, [urlFilters])

  const requestFilters = useCallback(
    (next: DeletedLeadsFilters) => {
      const nextKey = serializeDeletedLeadsFilters(next).toString()
      commit(requestDeletedLeadsFilters(requestedRef.current, next, nextKey))
      replaceUrl(next)
    },
    [commit, replaceUrl],
  )

  const setFilter = useCallback(
    <K extends keyof DeletedLeadsFilters>(key: K, value: DeletedLeadsFilters[K]) => {
      requestFilters(changeDeletedLeadsFilter(latestFilters(), key, value))
    },
    [latestFilters, requestFilters],
  )

  /** Vários filtros numa só troca de URL (o período muda início e fim juntos). Volta para a primeira página. */
  const setFilters = useCallback(
    (patch: Partial<DeletedLeadsFilters>) => {
      requestFilters({ ...latestFilters(), ...patch, page: 1 })
    },
    [latestFilters, requestFilters],
  )

  /** Ordenação e direção juntas, numa só troca de URL (chamar setFilter duas vezes perderia uma delas). */
  const setSort = useCallback(
    (sort: DeletedLeadsFilters["sort"], dir: DeletedLeadsFilters["dir"]) => {
      requestFilters({ ...latestFilters(), sort, dir, page: 1 })
    },
    [latestFilters, requestFilters],
  )

  const clearFilters = useCallback(() => {
    const base = latestFilters()
    requestFilters({
      ...DEFAULT_DELETED_LEADS_FILTERS,
      pageSize: base.pageSize,
      sort: base.sort,
      dir: base.dir,
    })
  }, [latestFilters, requestFilters])

  return { filters, requestFilters, setFilter, setFilters, setSort, clearFilters }
}
