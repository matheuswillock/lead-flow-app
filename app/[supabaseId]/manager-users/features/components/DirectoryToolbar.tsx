"use client"

import { RefreshCw } from "lucide-react"
import { extractActivePathKeys } from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers"
import { HeaderFiltersBar } from "@/app/[supabaseId]/components/header-filters/HeaderFiltersBar"
import { useSyncedFilterQuery } from "@/app/[supabaseId]/components/header-filters/useSyncedFilterQuery"
import { Button } from "@/components/reui/button"
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types"

type DirectoryToolbarProps<TFilters> = {
  search: { label: string; placeholder: string; value: string; onChange: (value: string) => void }
  filters: TFilters
  hasFilters: boolean
  toQuery: (filters: TFilters) => FilterQuery
  fromQuery: (query: FilterQuery) => TFilters
  buildFields: (activeKeys: Set<string>) => FilterField[]
  onFiltersChange: (filters: TFilters) => void
  onClearFilters: () => void
  onRefresh: () => void
}

/** Busca, filtros e atualização, iguais nas abas Usuários e Times. */
export function DirectoryToolbar<TFilters>(props: DirectoryToolbarProps<TFilters>) {
  const { search, filters, hasFilters, toQuery, fromQuery, buildFields, onFiltersChange, onClearFilters, onRefresh } = props
  const { query, handleQueryChange } = useSyncedFilterQuery({
    state: filters,
    toQuery,
    fromQuery,
    serializeState: JSON.stringify,
    onStateChange: onFiltersChange,
  })
  return (
    <HeaderFiltersBar
      className="flex-row items-start"
      search={{
        value: search.value,
        onChange: search.onChange,
        placeholder: search.placeholder,
        ariaLabel: search.label,
        className: "sm:w-72",
      }}
      filters={{ fields: buildFields(extractActivePathKeys(query)), query, onQueryChange: handleQueryChange }}
      hasActiveFilters={hasFilters}
      onClearAll={onClearFilters}
      actions={
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Atualizar lista"
          title="Atualizar lista"
          onClick={onRefresh}
        >
          <RefreshCw />
        </Button>
      }
    />
  )
}
