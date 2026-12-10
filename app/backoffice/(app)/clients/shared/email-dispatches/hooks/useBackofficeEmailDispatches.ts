"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { DateRange } from "react-day-picker"
import { fetchClientEmailDispatches, fetchUserEmailDispatches } from "../service"
import {
  DEFAULT_BACKOFFICE_EMAIL_DISPATCH_FILTERS,
  type BackofficeEmailDispatchFilters,
  type BackofficeEmailDispatchItem,
  type BackofficeEmailDispatchMemberOption,
  type BackofficeEmailPagination,
} from "../types"

const SEARCH_DEBOUNCE_MS = 300

function filtersToDateRange(filters: BackofficeEmailDispatchFilters): DateRange | undefined {
  if (!filters.dateFrom && !filters.dateTo) return undefined
  return {
    from: filters.dateFrom ? new Date(filters.dateFrom) : undefined,
    to: filters.dateTo ? new Date(filters.dateTo) : undefined,
  }
}

function dateRangeToFilterValues(
  range: DateRange | undefined
): Pick<BackofficeEmailDispatchFilters, "dateFrom" | "dateTo"> {
  if (!range?.from && !range?.to) {
    return { dateFrom: null, dateTo: null }
  }

  return {
    dateFrom: range?.from ? range.from.toISOString() : null,
    dateTo: range?.to ? range.to.toISOString() : null,
  }
}

export type BackofficeEmailDispatchesScope =
  | { kind: "profile"; profileId: string }
  | { kind: "client"; masterId: string }

export function useBackofficeEmailDispatches(
  scope: BackofficeEmailDispatchesScope | null,
  enabled: boolean
) {
  const [filters, setFilters] = useState<BackofficeEmailDispatchFilters>(
    DEFAULT_BACKOFFICE_EMAIL_DISPATCH_FILTERS
  )
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [items, setItems] = useState<BackofficeEmailDispatchItem[]>([])
  const [members, setMembers] = useState<BackofficeEmailDispatchMemberOption[]>([])
  const [pagination, setPagination] = useState<BackofficeEmailPagination | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchInput, setSearchInput] = useState("")

  const fetchingRef = useRef(false)
  const lastSuccessKeyRef = useRef<string | null>(null)
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const scopeKey = scope
    ? scope.kind === "profile"
      ? `profile:${scope.profileId}`
      : `client:${scope.masterId}`
    : null

  const resetState = useCallback(() => {
    setFilters(DEFAULT_BACKOFFICE_EMAIL_DISPATCH_FILTERS)
    setSearchInput("")
    setPage(1)
    setPageSize(10)
    setItems([])
    setMembers([])
    setPagination(null)
    setError(null)
    lastSuccessKeyRef.current = null
  }, [])

  useEffect(() => {
    resetState()
  }, [enabled, scopeKey, resetState])

  const loadDispatches = useCallback(
    async (
      activeScope: BackofficeEmailDispatchesScope,
      currentFilters: BackofficeEmailDispatchFilters,
      currentPage: number,
      currentPageSize: number
    ) => {
      const requestKey = JSON.stringify({
        scope: activeScope,
        currentFilters,
        currentPage,
        currentPageSize,
      })

      if (fetchingRef.current || lastSuccessKeyRef.current === requestKey) return

      fetchingRef.current = true
      setIsLoading(true)
      setError(null)

      try {
        const result =
          activeScope.kind === "profile"
            ? await fetchUserEmailDispatches(activeScope.profileId, {
                filters: currentFilters,
                page: currentPage,
                pageSize: currentPageSize,
              })
            : await fetchClientEmailDispatches(activeScope.masterId, {
                filters: currentFilters,
                page: currentPage,
                pageSize: currentPageSize,
              })

        setItems(result.items)
        if (result.members) {
          setMembers(result.members)
        }
        setPagination(result.pagination)
        lastSuccessKeyRef.current = requestKey
      } catch (fetchError) {
        console.error("[useBackofficeEmailDispatches][loadDispatches]", fetchError)
        setError(
          fetchError instanceof Error
            ? fetchError.message
            : "Erro ao carregar histórico de e-mails enviados."
        )
        setItems([])
        setPagination(null)
      } finally {
        fetchingRef.current = false
        setIsLoading(false)
      }
    },
    []
  )

  useEffect(() => {
    if (!enabled || !scope) return
    void loadDispatches(scope, filters, page, pageSize)
  }, [enabled, scope, filters, page, pageSize, loadDispatches])

  const updateFilters = useCallback((patch: Partial<BackofficeEmailDispatchFilters>) => {
    lastSuccessKeyRef.current = null
    setPage(1)
    setFilters((current) => ({ ...current, ...patch }))
  }, [])

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchInput(value)
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
      searchDebounceRef.current = setTimeout(() => {
        updateFilters({ query: value })
      }, SEARCH_DEBOUNCE_MS)
    },
    [updateFilters]
  )

  const handleDateRangeChange = useCallback(
    (range: DateRange | undefined) => {
      updateFilters(dateRangeToFilterValues(range))
    },
    [updateFilters]
  )

  const clearFilters = useCallback(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    setSearchInput("")
    lastSuccessKeyRef.current = null
    setPage(1)
    setFilters(DEFAULT_BACKOFFICE_EMAIL_DISPATCH_FILTERS)
  }, [])

  const hasActiveFilters =
    filters.query.trim().length > 0 ||
    filters.statuses.length > 0 ||
    filters.providers.length > 0 ||
    filters.categories.length > 0 ||
    filters.memberProfileId !== null ||
    filters.dateFrom !== null ||
    filters.dateTo !== null

  return {
    filters,
    searchInput,
    dateRange: filtersToDateRange(filters),
    page,
    pageSize,
    items,
    members,
    pagination,
    isLoading,
    error,
    hasActiveFilters,
    setPage,
    setPageSize: (value: number) => {
      lastSuccessKeyRef.current = null
      setPage(1)
      setPageSize(value)
    },
    updateFilters,
    handleSearchChange,
    handleDateRangeChange,
    clearFilters,
  }
}
