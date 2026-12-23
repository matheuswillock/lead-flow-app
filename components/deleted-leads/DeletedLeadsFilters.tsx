"use client"

import { useCallback, useMemo, type ReactNode } from "react"
import { Calendar, Hourglass, Route, Tag, UserCheck, UserX, Users } from "lucide-react"
import { HeaderFiltersBar } from "@/app/[supabaseId]/components/header-filters/HeaderFiltersBar"
import { extractActivePathKeys } from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers"
import {
  buildMemberFilterOptions,
  buildStageFilterOptions,
  dateRangeValueText,
  renderDateRangeValue,
  renderLeadStatusValue,
  renderMemberSelectionValue,
} from "@/app/[supabaseId]/components/header-filters/filterOptionRenderers"
import { DATE_BETWEEN_OPERATOR, SINGLE_IS_OPERATOR } from "@/app/[supabaseId]/components/header-filters/filterPtBrLocale"
import { useSyncedFilterQuery } from "@/app/[supabaseId]/components/header-filters/useSyncedFilterQuery"
import type { FilterField, FilterOption } from "@/components/reui/filters/filters-types"
import {
  DELETED_LEAD_EXPIRY_FIELD,
  DELETED_LEAD_PERIOD_FIELD,
  deletedLeadValuesToFilterQuery,
  filterQueryToDeletedLeadValues,
  serializeDeletedLeadRuleValues,
  type DeletedLeadFilterValues,
  type DeletedLeadRuleValues,
} from "./deletedLeadFilterQuery"
import type { DeletedLeadFilterOption, DeletedLeadPeopleOptions } from "./deletedLeadTypes"
import { useDebouncedSearch } from "./useDebouncedSearch"

export type { DeletedLeadFilterValues } from "./deletedLeadFilterQuery"

export type DeletedLeadFilterOptionList = ReadonlyArray<{ value: string; label: string }>

export type DeletedLeadsFiltersProps = {
  values: DeletedLeadFilterValues
  people: DeletedLeadPeopleOptions
  statusOptions: DeletedLeadFilterOptionList
  /** Etapas do funil do time ganham a cor da etapa, como no CRM. O backoffice tem status próprios, sem cor. */
  stageColors?: boolean
  sourceOptions: DeletedLeadFilterOptionList
  expiryOptions: ReadonlyArray<{ value: number; label: string }>
  activeCount: number
  /** Só os filtros que mudaram, numa única troca. */
  onChange: (patch: Partial<DeletedLeadFilterValues>) => void
  onClearAll: () => void
}

/** Pessoa filtrada que não veio na lista (link antigo ou lista ainda carregando) continua com nome na etiqueta. */
function peopleOptions(people: DeletedLeadFilterOption[], selectedId: string) {
  const missing = selectedId !== "" && !people.some((person) => person.id === selectedId)
  return buildMemberFilterOptions(missing ? [...people, { id: selectedId, name: "Usuário" }] : people)
}

/** Busca e filtros da lixeira no mesmo padrão RE UI do CRM e das transferências. */
export function DeletedLeadsFilters({
  values,
  people,
  statusOptions,
  stageColors = false,
  sourceOptions,
  expiryOptions,
  activeCount,
  onChange,
  onClearAll,
}: DeletedLeadsFiltersProps) {
  const changeSearch = useCallback((q: string) => onChange({ q }), [onChange])
  const search = useDebouncedSearch(values.q, changeSearch)
  const clearAll = () => {
    search.clearDraft()
    onClearAll()
  }

  const { query, handleQueryChange } = useSyncedFilterQuery<DeletedLeadRuleValues>({
    state: values,
    toQuery: deletedLeadValuesToFilterQuery,
    fromQuery: filterQueryToDeletedLeadValues,
    serializeState: serializeDeletedLeadRuleValues,
    onStateChange: onChange,
  })
  const activeFields = useMemo(() => extractActivePathKeys(query), [query])

  const fields = useMemo<FilterField[]>(() => {
    const select = (id: string, label: string, icon: ReactNode, options: FilterOption[], renderValue?: unknown): FilterField => ({
      id,
      label,
      icon,
      type: "select",
      options,
      operators: SINGLE_IS_OPERATOR,
      defaultOperator: "is",
      renderValue: renderValue as FilterField["renderValue"],
      disabled: activeFields.has(id),
      data: { allowDuplicate: false },
    })
    const person = (id: "deletedBy" | "sdr" | "closer", label: string, icon: ReactNode) => {
      const options = peopleOptions(people[id], values[id])
      return options.length > 0 ? [select(id, label, icon, options as FilterOption[], renderMemberSelectionValue)] : []
    }
    return [
      {
        id: DELETED_LEAD_PERIOD_FIELD,
        label: "Excluído em",
        icon: <Calendar className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activeFields.has(DELETED_LEAD_PERIOD_FIELD),
        data: { allowDuplicate: false },
      },
      ...person("deletedBy", "Excluído por", <UserX className="size-3.5" />),
      ...person("sdr", "SDR", <Users className="size-3.5" />),
      ...person("closer", "Closer", <UserCheck className="size-3.5" />),
      stageColors
        ? select("status", "Status", <Tag className="size-3.5" />, buildStageFilterOptions(statusOptions) as FilterOption[], renderLeadStatusValue)
        : select("status", "Status", <Tag className="size-3.5" />, [...statusOptions]),
      select("source", "Origem", <Route className="size-3.5" />, [...sourceOptions]),
      select(
        DELETED_LEAD_EXPIRY_FIELD,
        "Prazo",
        <Hourglass className="size-3.5" />,
        expiryOptions.map((option) => ({ value: String(option.value), label: option.label })),
      ),
    ]
  }, [activeFields, expiryOptions, people, sourceOptions, stageColors, statusOptions, values])

  return (
    <HeaderFiltersBar
      search={{
        value: search.draft,
        onChange: search.setDraft,
        placeholder: "Nome, código, e-mail ou telefone",
        ariaLabel: "Buscar",
        className: "w-full sm:w-80",
      }}
      filters={{ fields, query, onQueryChange: handleQueryChange }}
      hasActiveFilters={activeCount > 0}
      onClearAll={clearAll}
    />
  )
}
