"use client"

import * as React from "react"
import {
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react"
import { LeadsMultiFilter } from "@/app/[supabaseId]/components/leads-filters/LeadsMultiFilter"
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  endOfMonthInTz,
  formatIntimezone,
  nowInTz,
  startOfMonthInTz,
} from "@/lib/dates"
import { cn } from "@/lib/utils"
import { useCalendarContext } from "../context/CalendarContext"
import type {
  CalendarMeetingStatusFilterValue,
  CalendarPriorityFilterValue,
  CalendarSourceFilterValue,
  CalendarViewMode,
} from "../context/CalendarTypes"
import { getWeekGridDays, getWeekOfMonthNumber } from "../utils/calendarHelpers"

const SOURCE_OPTIONS = [
  { value: "meetings", label: "Reuniões" },
  { value: "tasks", label: "Tarefas" },
]

const PRIORITY_OPTIONS = [
  { value: "urgent", label: "Urgentes" },
  { value: "overdue", label: "Vencidas" },
]

const MEETING_STATUS_OPTIONS = [
  { value: "scheduled", label: "Agendada" },
  { value: "completed", label: "Concluída" },
  { value: "canceled", label: "Cancelada" },
  { value: "overdue", label: "Vencida" },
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

  return (
    <div className="flex flex-col bg-card">
      <div className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Date badge + Month title + Week pill + Range */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            aria-hidden="true"
            className="flex w-11 shrink-0 flex-col items-center overflow-hidden rounded-lg border border-border bg-card"
          >
            <span className="w-full bg-muted/70 py-0.5 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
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
              <Badge variant="default" className="px-1.5 py-0 text-[10px]">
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
          <div className="flex flex-wrap items-center gap-2 bg-muted/25 px-4 py-2.5 sm:px-5">
            {(searchOpen || leadSearchFilter) && (
              <div className="relative w-full sm:w-72">
                <Input
                  id="lead-search-filter"
                  value={leadSearchFilter}
                  onChange={(event) => setLeadSearchFilter(event.target.value)}
                  placeholder="Nome, ID, código ou e-mail..."
                  className="h-9 pr-8 bg-card"
                />
                {leadSearchFilter && (
                  <button
                    type="button"
                    aria-label="Limpar busca"
                    onClick={() => setLeadSearchFilter("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            )}

            {(filtersExpanded || activeFiltersCount > 0) && (
              <div className="flex flex-wrap items-center gap-2">
                {closerOptions.length > 0 && (
                  <LeadsMultiFilter
                    title="Closer"
                    options={closerOptions}
                    selectedValues={closerFilter}
                    onChange={setCloserFilter}
                  />
                )}
                <LeadsMultiFilter
                  title="Tipo"
                  options={SOURCE_OPTIONS}
                  selectedValues={sourceFilter}
                  onChange={(values) => {
                    const typed = values.filter(
                      (v): v is CalendarSourceFilterValue =>
                        v === "meetings" || v === "tasks"
                    )
                    setSourceFilter(
                      typed.length === 0 ? ["meetings", "tasks"] : typed
                    )
                  }}
                />
                <LeadsMultiFilter
                  title="Prioridade"
                  options={PRIORITY_OPTIONS}
                  selectedValues={priorityFilter}
                  onChange={(values) =>
                    setPriorityFilter(
                      values.filter(
                        (v): v is CalendarPriorityFilterValue =>
                          v === "urgent" || v === "overdue"
                      )
                    )
                  }
                />
                <LeadsMultiFilter
                  title="Status reunião"
                  options={MEETING_STATUS_OPTIONS}
                  selectedValues={meetingStatusFilter}
                  onChange={(values) =>
                    setMeetingStatusFilter(
                      values.filter(
                        (v): v is CalendarMeetingStatusFilterValue =>
                          v === "scheduled" ||
                          v === "completed" ||
                          v === "canceled" ||
                          v === "overdue"
                      )
                    )
                  }
                />
              </div>
            )}

            {hasAnyFilter && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className={cn("text-xs text-muted-foreground max-lg:h-11")}
              >
                Limpar filtros
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
