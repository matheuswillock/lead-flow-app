"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  batchRestoreItems,
  keepFailedSelection,
  summarizeBatchRestore,
  toggleLeadSelection,
  toggleSelectAllRestorable,
  type BatchRestoreSummary,
} from "@/components/deleted-leads/deletedLeadBatch"
import { DeletedLeadsApiError } from "@/components/deleted-leads/deletedLeadsApiErrors"
import { createLatestRequestGate } from "@/components/deleted-leads/latestRequestGate"
import {
  DEFAULT_DELETED_LEADS_FILTERS,
  changeDeletedLeadsFilter,
  parseDeletedLeadsFilters,
  resolvePageForTotal,
  serializeDeletedLeadsFilters,
  type DeletedLeadsFilters,
} from "@/components/deleted-leads/deletedLeadUrlFilters"
import type {
  DeletedLeadAuditEntry,
  DeletedLeadItem,
  DeletedLeadsPage,
  RestoreLeadOutcome,
} from "@/components/deleted-leads/deletedLeadTypes"
import type { IBackofficeDeletedLeadsService } from "../services/IBackofficeDeletedLeadsService"
import type { BackofficeDeletedLeadsScope } from "./BackofficeDeletedLeadsTypes"

type ListState = {
  data: DeletedLeadsPage | null
  /** Consulta (filtros e página) à qual `data` pertence. */
  dataQueryKey: string | null
  isLoading: boolean
  error: string | null
  /** 403: quem não é gerente não vê a lixeira. */
  forbidden: boolean
}

const INITIAL_LIST_STATE: ListState = { data: null, dataQueryKey: null, isLoading: false, error: null, forbidden: false }
const LIST_FALLBACK = "Não foi possível carregar os leads excluídos."

function scopeKeyOf(scope: BackofficeDeletedLeadsScope): string {
  return scope.kind === "client" ? `client:${scope.masterId}` : "crm"
}

/**
 * Estado da lixeira do backoffice. Filtros na URL, seleção para restaurar em lote e mutações
 * por um caminho só. A tela não conhece a API: fala com o serviço da feature.
 */
export function useBackofficeDeletedLeadsHook(
  scope: BackofficeDeletedLeadsScope,
  service: IBackofficeDeletedLeadsService,
) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const rawQuery = searchParams.toString()
  const filters = useMemo(() => parseDeletedLeadsFilters(new URLSearchParams(rawQuery)), [rawQuery])
  const queryKey = serializeDeletedLeadsFilters(filters).toString()
  const scopeKey = scopeKeyOf(scope)

  const [listState, setListState] = useState<ListState>(INITIAL_LIST_STATE)
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set())
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [restoringTeamId, setRestoringTeamId] = useState<string | null>(null)
  const [batchBusy, setBatchBusy] = useState(false)
  const [batchSummary, setBatchSummary] = useState<BatchRestoreSummary | null>(null)
  const gateRef = useRef(createLatestRequestGate())
  const batchBusyRef = useRef(false)

  /** Escopo trocado: lista, seleção e resultado do lote saem de cena. */
  useEffect(() => {
    gateRef.current.begin()
    setListState(INITIAL_LIST_STATE)
    setSelectedIds(new Set())
    setBatchSummary(null)
  }, [scopeKey])

  /** Mudou página ou filtro: a seleção e o aviso do lote são de outra consulta. */
  useEffect(() => {
    setSelectedIds(new Set())
    setBatchSummary(null)
  }, [queryKey])

  const loadList = useCallback(
    async (currentFilters: DeletedLeadsFilters, currentQueryKey: string) => {
      const token = gateRef.current.begin()
      setListState((previous) => ({ ...previous, isLoading: true, error: null, forbidden: false }))
      try {
        const data = await service.list(scope, currentFilters)
        if (!gateRef.current.isLatest(token)) return
        setListState({ data, dataQueryKey: currentQueryKey, isLoading: false, error: null, forbidden: false })
      } catch (error) {
        if (!gateRef.current.isLatest(token)) return
        const forbidden = error instanceof DeletedLeadsApiError && error.status === 403
        const message = error instanceof Error && error.message ? error.message : LIST_FALLBACK
        setListState((previous) => ({ ...previous, isLoading: false, error: forbidden ? null : message, forbidden }))
      }
    },
    [service, scope],
  )

  useEffect(() => {
    void loadList(filters, queryKey)
  }, [filters, queryKey, loadList])

  const { data, dataQueryKey } = listState
  const pageTarget = data && dataQueryKey === queryKey
    ? resolvePageForTotal({ page: filters.page, total: data.total, totalPages: data.totalPages })
    : filters.page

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

  const retry = useCallback(() => loadList(filters, queryKey), [filters, queryKey, loadList])

  const toggleLead = useCallback((leadId: string) => {
    setSelectedIds((previous) => toggleLeadSelection(previous, leadId))
  }, [])

  const toggleAllOnPage = useCallback(() => {
    setSelectedIds((previous) => toggleSelectAllRestorable(previous, data?.items ?? []))
  }, [data])

  /** Restaura um lead. Um clique por vez: enquanto a chamada corre, o botão fica travado. */
  const restoreOne = useCallback(
    async (item: DeletedLeadItem): Promise<RestoreLeadOutcome> => {
      if (restoringId) throw new Error("Já há uma restauração em andamento.")
      setRestoringId(item.id)
      try {
        const outcome = await service.restore(item)
        await loadList(filters, queryKey)
        return outcome
      } finally {
        setRestoringId(null)
      }
    },
    [service, restoringId, filters, queryKey, loadList],
  )

  /** Restaura os leads selecionados. Mantém selecionados só os que falharam. */
  const restoreSelected = useCallback(
    async (targets: DeletedLeadItem[]): Promise<BatchRestoreSummary | null> => {
      if (batchBusyRef.current) return null
      const items = batchRestoreItems(targets)
      if (!items) throw new Error("Algum lead selecionado não tem time. Atualize a lista e tente de novo.")
      batchBusyRef.current = true
      setBatchBusy(true)
      try {
        const results = await service.restoreBatch(items)
        const summary = summarizeBatchRestore(results)
        setBatchSummary(summary)
        setSelectedIds(keepFailedSelection(summary.failures.map((failure) => failure.leadId)))
        await loadList(filters, queryKey)
        return summary
      } finally {
        batchBusyRef.current = false
        setBatchBusy(false)
      }
    },
    [service, filters, queryKey, loadList],
  )

  /** Restaura o time excluído. Os leads continuam na lixeira até serem restaurados. */
  const restoreTeam = useCallback(
    async (item: DeletedLeadItem): Promise<void> => {
      if (!item.teamId) throw new Error("Este lead não tem time.")
      setRestoringTeamId(item.teamId)
      try {
        await service.restoreTeam(item.teamId)
        await loadList(filters, queryKey)
      } finally {
        setRestoringTeamId(null)
      }
    },
    [service, filters, queryKey, loadList],
  )

  const fetchAudit = useCallback(
    (leadId: string): Promise<DeletedLeadAuditEntry[]> => service.listAudit(leadId),
    [service],
  )

  const selectedItems = useMemo(
    () => (data?.items ?? []).filter((item) => selectedIds.has(item.id) && item.canRestore),
    [data, selectedIds],
  )

  return {
    filters,
    data: listState.data,
    isLoading: listState.isLoading,
    error: listState.error,
    forbidden: listState.forbidden,
    setFilter,
    setSort,
    clearFilters,
    retry,
    selectedIds,
    selectedItems,
    toggleLead,
    toggleAllOnPage,
    restoreOne,
    restoreSelected,
    restoreTeam,
    restoringId,
    restoringTeamId,
    batchBusy,
    batchSummary,
    clearBatchSummary: () => setBatchSummary(null),
    fetchAudit,
  }
}

export type BackofficeDeletedLeadsHookValue = ReturnType<typeof useBackofficeDeletedLeadsHook>
