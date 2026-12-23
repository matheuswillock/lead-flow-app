"use client"

import * as React from "react"
import {
  AlertTriangle,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Layers,
  Search,
  SlidersHorizontal,
  UserCheck,
} from "lucide-react"
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types"
import { HeaderFiltersBar } from "@/app/[supabaseId]/components/header-filters/HeaderFiltersBar"
import { MULTI_ANY_OF_OPERATOR } from "@/app/[supabaseId]/components/header-filters/filterPtBrLocale"
import {
  buildMemberFilterOptions,
  buildSemanticBadgeOptions,
  renderMemberSelectionValue,
  renderSemanticSelectionValue,
} from "@/app/[supabaseId]/components/header-filters/filterOptionRenderers"
import { useSyncedFilterQuery } from "@/app/[supabaseId]/components/header-filters/useSyncedFilterQuery"
import { extractActivePathKeys } from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers"
import {
  calendarStateToFilterQuery,
  filterQueryToCalendarState,
  serializeCalendarFilters,
  type CalendarFiltersState,
} from "@/app/[supabaseId]/components/header-filters/adapters/calendarFilterAdapter"
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import { Separator } from "@/components/reui/separator"
import {
  endOfMonthInTz,
  formatIntimezone,
  nowInTz,
  startOfMonthInTz,
} from "@/lib/dates"
import { useCalendarContext } from "../context/CalendarContext"
import type { CalendarViewMode } from "../context/CalendarTypes"
import { getWeekGridDays, getWeekOfMonthNumber } from "../utils/calendarHelpers"

const SOURCE_OPTIONS = [
  { value: "meetings", label: "Reuniões" },
  { value: "tasks", label: "Tarefas" },
]

const PRIORITY_ITEMS = [
  { value: "urgent", label: "Urgentes", tone: "warning" as const },
  { value: "overdue", label: "Vencidas", tone: "danger" as const },
]

const MEETING_STATUS_ITEMS = [
  { value: "scheduled", label: "Agendada", tone: "info" as const },
  { value: "completed", label: "Concluída", tone: "success" as const },
  { value: "canceled", label: "Cancelada", tone: "neutral" as const },
  { value: "overdue", label: "Vencida", tone: "danger" as const },
]

type CalendarToolbarProps = {
  onOpenSchedulePicker: () => void
}

export function CalendarToolbar({ onOpenSchedulePicker }: CalendarToolbarProps) {
  const {
    viewMode,
    anchorDate,
    tz,
    leadSearchFilter,
    closerFilter,
    sourceFilter,
    priorityFilter,
    meetingStatusFilter,
    closerOptions,
    setViewMode,
    goToToday,
    goToPrevious,
    goToNext,
    setLeadSearchFilter,
    setCloserFilter,
    setSourceFilter,
    setPriorityFilter,
    setMeetingStatusFilter,
    clearFilters,
  } = useCalendarContext()

  const [filtersExpanded, setFiltersExpanded] = React.useState(false)
  const [searchOpen, setSearchOpen] = React.useState(false)

  const now = React.useMemo(() => nowInTz(tz), [tz])
  const todayMonthShort = React.useMemo(
    () => formatIntimezone(now, "MMM", tz).replace(".", "").toUpperCase(),
    [now, tz]
  )
  const todayDayNumber = React.useMemo(
    () => formatIntimezone(now, "d", tz),
    [now, tz]
  )

  const monthTitle = React.useMemo(
    () => formatIntimezone(anchorDate, "MMMM yyyy", tz),
    [anchorDate, tz]
  )
  const weekNumber = React.useMemo(
    () => getWeekOfMonthNumber(anchorDate, tz),
    [anchorDate, tz]
  )

  const rangeLabel = React.useMemo(() => {
    if (viewMode === "month") {
      const start = startOfMonthInTz(anchorDate, tz)
      const end = endOfMonthInTz(anchorDate, tz)
      return `${formatIntimezone(start, "d MMM yyyy", tz)} – ${formatIntimezone(end, "d MMM yyyy", tz)}`
    }
    if (viewMode === "week") {
      const days = getWeekGridDays(anchorDate, tz)
      const first = days[0]?.date ?? anchorDate
      const last = days[days.length - 1]?.date ?? anchorDate
      return `${formatIntimezone(first, "d MMM yyyy", tz)} – ${formatIntimezone(last, "d MMM yyyy", tz)}`
    }
    return formatIntimezone(anchorDate, "EEEE, d 'de' MMMM 'de' yyyy", tz)
  }, [viewMode, anchorDate, tz])

  const activeFiltersCount = React.useMemo(() => {
    let count = 0
    if (closerFilter.length > 0) count += 1
    if (sourceFilter.length !== 2) count += 1
    if (priorityFilter.length > 0) count += 1
    if (meetingStatusFilter.length > 0) count += 1
    return count
  }, [closerFilter, sourceFilter, priorityFilter, meetingStatusFilter])

  const hasAnyFilter = activeFiltersCount > 0 || leadSearchFilter.trim().length > 0

  const calendarFilterState = React.useMemo<CalendarFiltersState>(
    () => ({
      closerFilter,
      sourceFilter,
      priorityFilter,
      meetingStatusFilter,
    }),
    [closerFilter, meetingStatusFilter, priorityFilter, sourceFilter]
  )

  const handleCalendarStateChange = React.useCallback(
    (next: CalendarFiltersState) => {
      if (JSON.stringify(next.closerFilter) !== JSON.stringify(closerFilter)) {
        setCloserFilter(next.closerFilter)
      }
      if (JSON.stringify(next.sourceFilter) !== JSON.stringify(sourceFilter)) {
        setSourceFilter(next.sourceFilter)
      }
      if (JSON.stringify(next.priorityFilter) !== JSON.stringify(priorityFilter)) {
        setPriorityFilter(next.priorityFilter)
      }
      if (
        JSON.stringify(next.meetingStatusFilter) !==
        JSON.stringify(meetingStatusFilter)
      ) {
        setMeetingStatusFilter(next.meetingStatusFilter)
      }
    },
    [
      closerFilter,
      meetingStatusFilter,
      priorityFilter,
      setCloserFilter,
      setMeetingStatusFilter,
      setPriorityFilter,
      setSourceFilter,
      sourceFilter,
    ]
  )

  const { query: calendarFilterQuery, handleQueryChange: handleCalendarFilterQueryChange } =
    useSyncedFilterQuery({
      state: calendarFilterState,
      toQuery: calendarStateToFilterQuery,
      fromQuery: (nextQuery: FilterQuery) => filterQueryToCalendarState(nextQuery),
      serializeState: serializeCalendarFilters,
      onStateChange: handleCalendarStateChange,
    })

  const activeCalendarPathKeys = React.useMemo(
    () => extractActivePathKeys(calendarFilterQuery),
    [calendarFilterQuery]
  )

  const memberCloserOptions = React.useMemo(
    () =>
      buildMemberFilterOptions(
        closerOptions.map((closer) => ({
          id: closer.value,
          name: closer.label,
        }))
      ),
    [closerOptions]
  )

  const priorityOptions = React.useMemo(
    () => buildSemanticBadgeOptions(PRIORITY_ITEMS),
    []
  )

  const meetingStatusOptions = React.useMemo(
    () => buildSemanticBadgeOptions(MEETING_STATUS_ITEMS),
    []
  )

  const calendarFilterFields = React.useMemo<FilterField[]>(() => {
    const nextFields: FilterField[] = []
    if (memberCloserOptions.length > 0) {
      nextFields.push({
        id: "closer",
        label: "Closer",
        type: "multiselect",
        icon: <UserCheck className="size-3.5" />,
        options: memberCloserOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderMemberSelectionValue as FilterField["renderValue"],
        disabled: activeCalendarPathKeys.has("closer"),
        data: { allowDuplicate: false },
      })
    }
    nextFields.push(
      {
        id: "source",
        label: "Tipo",
        type: "multiselect",
        icon: <Layers className="size-3.5" />,
        options: SOURCE_OPTIONS,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        disabled: activeCalendarPathKeys.has("source"),
        data: { allowDuplicate: false },
      },
      {
        id: "priority",
        label: "Prioridade",
        type: "multiselect",
        icon: <AlertTriangle className="size-3.5" />,
        options: priorityOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderSemanticSelectionValue as FilterField["renderValue"],
        disabled: activeCalendarPathKeys.has("priority"),
        data: { allowDuplicate: false },
      },
      {
        id: "meetingStatus",
        label: "Status reunião",
        type: "multiselect",
        icon: <CalendarCheck2 className="size-3.5" />,
        options: meetingStatusOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderSemanticSelectionValue as FilterField["renderValue"],
        disabled: activeCalendarPathKeys.has("meetingStatus"),
        data: { allowDuplicate: false },
      }
    )
    return nextFields
  }, [
    activeCalendarPathKeys,
    meetingStatusOptions,
    memberCloserOptions,
    priorityOptions,
  ])

  return (
    <div className="flex flex-col bg-card">
      <div className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Date badge + Month title + Week pill + Range */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            aria-hidden="true"
            className="flex w-11 shrink-0 flex-col items-center overflow-hidden rounded-lg border border-border bg-card"
          >
            <span className="w-full bg-muted/70 py-0.5 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {todayMonthShort}
            </span>
            <span className="py-1 text-base font-bold leading-none text-foreground">
              {todayDayNumber}
            </span>
          </div>

          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-base font-semibold capitalize tracking-tight text-foreground sm:text-lg">
                {monthTitle}
              </h1>
              <Badge variant="outline" className="text-[11px] font-medium">
                Semana {weekNumber}
              </Badge>
            </div>
            <p className="truncate text-xs text-muted-foreground capitalize">
              {rangeLabel}
            </p>
          </div>
        </div>

        {/* Right: Search, Filters, Nav (< Hoje >), View switcher, + Agendar Reunião */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={searchOpen || leadSearchFilter ? "secondary" : "ghost"}
            size="icon"
            className="max-lg:size-11"
            aria-label="Buscar eventos"
            aria-pressed={searchOpen || Boolean(leadSearchFilter)}
            onClick={() => setSearchOpen((prev) => !prev)}
          >
            <Search />
          </Button>

          <Button
            type="button"
            variant={filtersExpanded || activeFiltersCount > 0 ? "secondary" : "outline"}
            size="sm"
            className="gap-1.5 max-lg:h-11"
            aria-expanded={filtersExpanded}
            onClick={() => setFiltersExpanded((prev) => !prev)}
          >
            <SlidersHorizontal data-icon="inline-start" />
            <span>Filtros</span>
            {activeFiltersCount > 0 && (
              <Badge variant="default" className="px-1.5 py-0">
                {activeFiltersCount}
              </Badge>
            )}
          </Button>

          {/* Segmented < Hoje > */}
          <div
            role="group"
            aria-label="Navegação do calendário"
            className="inline-flex items-center overflow-hidden rounded-lg border border-border bg-card"
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="rounded-none border-r border-border max-lg:size-11"
              aria-label="Período anterior"
              onClick={goToPrevious}
            >
              <ChevronLeft />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-none px-3 font-medium max-lg:h-11"
              onClick={goToToday}
            >
              Hoje
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="rounded-none border-l border-border max-lg:size-11"
              aria-label="Próximo período"
              onClick={goToNext}
            >
              <ChevronRight />
            </Button>
          </div>

          <Select
            value={viewMode}
            onValueChange={(value) => setViewMode(value as CalendarViewMode)}
          >
            <SelectTrigger
              aria-label="Modo de visualização"
              className="w-[152px] max-lg:h-11"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="month">Visão mensal</SelectItem>
              <SelectItem value="week">Visão semanal</SelectItem>
              <SelectItem value="day">Visão diária</SelectItem>
            </SelectContent>
          </Select>

          <ReadOnlyActionGuard>
            <Button
              type="button"
              onClick={onOpenSchedulePicker}
              className="shrink-0 max-lg:h-11"
            >
              <CirclePlus data-icon="inline-start" />
              Agendar Reunião
            </Button>
          </ReadOnlyActionGuard>
        </div>
      </div>

      {/* Collapsible search & filter bar */}
      {(searchOpen || filtersExpanded || hasAnyFilter) && (
        <>
          <Separator />
          <div className="bg-muted/25 px-4 py-2.5 sm:px-5">
            <HeaderFiltersBar
              search={
                searchOpen || leadSearchFilter
                  ? {
                      id: "lead-search-filter",
                      value: leadSearchFilter,
                      onChange: setLeadSearchFilter,
                      placeholder: "Nome, ID, código ou e-mail...",
                      className: "w-full sm:w-72",
                    }
                  : undefined
              }
              filters={
                filtersExpanded || activeFiltersCount > 0
                  ? {
                      fields: calendarFilterFields,
                      query: calendarFilterQuery,
                      onQueryChange: handleCalendarFilterQueryChange,
                    }
                  : undefined
              }
              hasActiveFilters={hasAnyFilter}
              onClearAll={clearFilters}
              clearLabel="Limpar filtros"
            />
          </div>
        </>
      )}
    </div>
  )
}
