"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTeamContext } from "@/app/context/TeamContext"
import type { DeletedLeadAuditEntry } from "@/components/deleted-leads/deletedLeadTypes"
import { deletedLeadsService } from "../services/DeletedLeadsService"
import { DeletedLeadsApiError } from "@/components/deleted-leads/deletedLeadsApiErrors"
import {
  DEFAULT_DELETED_LEADS_FILTERS,
  changeDeletedLeadsFilter,
  parseDeletedLeadsFilters,
  resolvePageForTotal,
  serializeDeletedLeadsFilters,
  type DeletedLeadsFilters,
} from "@/components/deleted-leads/deletedLeadUrlFilters"
import { createLatestRequestGate } from "@/components/deleted-leads/latestRequestGate"
import { isPauseActive, latestPause, msUntilPauseEnds } from "./pauseState"
import type { DeletedLeadsPage, RestoreLeadOutcome } from "./DeletedLeadsTypes"

type ListState = {
  data: DeletedLeadsPage | null
  /** Consulta (filtros e página) à qual `data` pertence. Evita corrigir a página com dados de outra consulta. */
  dataQueryKey: string | null
  isLoading: boolean
  error: string | null
  /** 403: quem não é gestor não vê a lixeira. A tela mostra acesso restrito. */
  forbidden: boolean
}

const INITIAL_LIST_STATE: ListState = {
  data: null,
  dataQueryKey: null,
  isLoading: false,
  error: null,
  forbidden: false,
}

/**
 * Estado da lixeira. Os filtros vivem na URL: recarregar a página ou compartilhar o link mantém a
 * mesma lista. Mutações (restaurar, excluir) são chamadas daqui para a tela não conhecer a API.
 */
export function useDeletedLeadsHook() {
  const params = useParams<{ supabaseId: string }>()
  const supabaseId = params.supabaseId
  const { activeTeamId } = useTeamContext()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // Filtros derivados do texto da query: o mesmo conteúdo de URL não gera nova busca.
  const rawQuery = searchParams.toString()
  const filters = useMemo(() => parseDeletedLeadsFilters(new URLSearchParams(rawQuery)), [rawQuery])
  const queryKey = serializeDeletedLeadsFilters(filters).toString()
  const teamKey = `${supabaseId}|${activeTeamId ?? ""}`

  const [listState, setListState] = useState<ListState>(INITIAL_LIST_STATE)
  const [pauseOverride, setPauseOverride] = useState<string | null>(null)
  const gateRef = useRef(createLatestRequestGate())

  /** Time (ou lead) trocado: a lista, o aviso de pausa e qualquer resposta anterior saem de cena. */
  useEffect(() => {
    gateRef.current.begin()
    setListState(INITIAL_LIST_STATE)
    setPauseOverride(null)
  }, [teamKey])

  const loadList = useCallback(
    async (currentFilters: DeletedLeadsFilters, currentQueryKey: string) => {
      if (!supabaseId || !activeTeamId) return
      const token = gateRef.current.begin()
      setListState((previous) => ({ ...previous, isLoading: true, error: null, forbidden: false }))
      try {
        const data = await deletedLeadsService.list(supabaseId, activeTeamId, currentFilters)
        if (!gateRef.current.isLatest(token)) return
        setListState({ data, dataQueryKey: currentQueryKey, isLoading: false, error: null, forbidden: false })
      } catch (error) {
        if (!gateRef.current.isLatest(token)) return
        const forbidden = error instanceof DeletedLeadsApiError && error.status === 403
        const message = error instanceof Error ? error.message : "Não foi possível carregar os leads excluídos."
        setListState((previous) => ({ ...previous, isLoading: false, error: forbidden ? null : message, forbidden }))
      }
    },
    [supabaseId, activeTeamId],
  )

  useEffect(() => {
    void loadList(filters, queryKey)
  }, [filters, queryKey, teamKey, loadList])

  // Página acima da última (lead restaurado ou excluído era o último da página): volta para a última.
  const { data, dataQueryKey } = listState
  const pageTarget = data && dataQueryKey === queryKey
    ? resolvePageForTotal({ page: filters.page, total: data.total, totalPages: data.totalPages })
    : filters.page
  // Pausa: o aviso e o bloqueio acabam sozinhos no horário de liberação.
  const pausedUntilRaw = latestPause(data?.deletionPausedUntil ?? null, pauseOverride)
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    if (!pausedUntilRaw) return
    setNowMs(Date.now())
    const delay = msUntilPauseEnds(pausedUntilRaw, Date.now())
    if (delay === 0) return
    // Timer pode disparar alguns ms antes: usa o próprio horário de liberação como piso.
    const timer = window.setTimeout(() => setNowMs(Math.max(Date.now(), Date.parse(pausedUntilRaw))), delay)
    return () => window.clearTimeout(timer)
  }, [pausedUntilRaw])
  const pausedUntil = isPauseActive(pausedUntilRaw, nowMs) ? pausedUntilRaw : null

  const replaceFilters = useCallback(
    (next: DeletedLeadsFilters) => {
      const query = serializeDeletedLeadsFilters(next).toString()
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    },
    [pathname, router],
  )

  useEffect(() => {
    if (data && dataQueryKey === queryKey && pageTarget !== filters.page) {
      replaceFilters({ ...filters, page: pageTarget })
    }
  }, [data, dataQueryKey, queryKey, pageTarget, filters, replaceFilters])

  const setFilter = useCallback(
    <K extends keyof DeletedLeadsFilters>(key: K, value: DeletedLeadsFilters[K]) => {
      replaceFilters(changeDeletedLeadsFilter(filters, key, value))
    },
    [filters, replaceFilters],
  )

  /** Ordenação e direção juntas, numa só troca de URL (chamar setFilter duas vezes perderia uma delas). */
  const setSort = useCallback(
    (sort: DeletedLeadsFilters["sort"], dir: DeletedLeadsFilters["dir"]) => {
      replaceFilters({ ...filters, sort, dir, page: 1 })
    },
    [filters, replaceFilters],
  )

  const clearFilters = useCallback(() => {
    replaceFilters({
      ...DEFAULT_DELETED_LEADS_FILTERS,
      pageSize: filters.pageSize,
      sort: filters.sort,
      dir: filters.dir,
    })
  }, [filters, replaceFilters])

  /** Tentar de novo: a mesma carga da primeira vez (um só caminho). */
  const retry = useCallback(() => loadList(filters, queryKey), [filters, queryKey, loadList])

  const refreshAfterMutation = useCallback(() => loadList(filters, queryKey), [filters, queryKey, loadList])

  const restoreLead = useCallback(
    async (leadId: string): Promise<RestoreLeadOutcome> => {
      if (!activeTeamId) throw new Error("Selecione um time para restaurar o lead.")
      const outcome = await deletedLeadsService.restore(supabaseId, activeTeamId, leadId)
      await refreshAfterMutation()
      return outcome
    },
    [supabaseId, activeTeamId, refreshAfterMutation],
  )

  const purgeLead = useCallback(
    async (leadId: string, confirmLeadCode: string): Promise<void> => {
      if (!activeTeamId) throw new Error("Selecione um time para excluir o lead.")
      try {
        await deletedLeadsService.purge(supabaseId, activeTeamId, leadId, confirmLeadCode)
      } catch (error) {
        // 429: a pausa vinda da API vale para o aviso e para o bloqueio da tela, não só para o diálogo.
        if (error instanceof DeletedLeadsApiError && error.pausedUntil) setPauseOverride(error.pausedUntil)
        throw error
      }
      await refreshAfterMutation()
    },
    [supabaseId, activeTeamId, refreshAfterMutation],
  )

  const fetchAudit = useCallback(
    (leadId: string): Promise<DeletedLeadAuditEntry[]> => {
      if (!activeTeamId) return Promise.reject(new Error("Selecione um time para ver o histórico."))
      return deletedLeadsService.listAudit(supabaseId, activeTeamId, leadId)
    },
    [supabaseId, activeTeamId],
  )

  return {
    filters,
    data: listState.data,
    isLoading: listState.isLoading,
    error: listState.error,
    forbidden: listState.forbidden,
    /** Horário de liberação enquanto a pausa vale; null depois. */
    pausedUntil,
    setFilter,
    setSort,
    clearFilters,
    retry,
    restoreLead,
    purgeLead,
    fetchAudit,
  }
}
