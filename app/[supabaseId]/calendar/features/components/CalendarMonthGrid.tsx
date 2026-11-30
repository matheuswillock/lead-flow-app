"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { useCalendarContext } from "../context/CalendarContext"
import type { CalendarDisplayItem } from "../context/CalendarTypes"
import {
  EVENT_VARIANT_CLASSES,
  getMonthGridDays,
} from "../utils/calendarHelpers"

const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]
const MAX_VISIBLE_PILLS = 3

type CalendarMonthGridProps = {
  onSelectItem: (item: CalendarDisplayItem) => void
  onShowMoreForDay: (dateKey: string) => void
}

export function CalendarMonthGrid({
  onSelectItem,
  onShowMoreForDay,
}: CalendarMonthGridProps) {
  const {
    anchorDate,
    selectedDateKey,
    todayKey,
    tz,
    itemsByDateKey,
    setSelectedDateKey,
  } = useCalendarContext()

  const days = React.useMemo(
    () => getMonthGridDays(anchorDate, tz),
    [anchorDate, tz]
  )

  return (
    <div className="flex flex-1 flex-col min-h-0">
      {/* Weekday header */}
      <div className="grid grid-cols-7 border-t border-b border-border bg-muted/20">
        {WEEKDAY_LABELS.map((label, idx) => (
          <div
            key={label}
            className={cn(
              "py-2 text-center text-xs font-medium text-muted-foreground",
              idx < 6 && "border-r border-border"
            )}
          >
            {label}
          </div>
        ))}
      </div>

      {/* Month cells */}
      <div className="grid flex-1 grid-cols-7 auto-rows-[minmax(76px,1fr)] sm:auto-rows-[minmax(122px,1fr)]">
        {days.map((cell, index) => {
          const isToday = cell.dateKey === todayKey
          const isSelected = cell.dateKey === selectedDateKey
          const dayItems = itemsByDateKey.get(cell.dateKey) ?? []
          const visibleItems = dayItems.slice(0, MAX_VISIBLE_PILLS)
          const hiddenCount = dayItems.length - visibleItems.length
          const isLastColumn = index % 7 === 6
          const isLastRow = index >= days.length - 7

          return (
            <div
              key={cell.dateKey}
              role="button"
              tabIndex={0}
              aria-label={`Dia ${cell.dayNumber}, ${dayItems.length} eventos`}
              onClick={() => setSelectedDateKey(cell.dateKey)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault()
                  setSelectedDateKey(cell.dateKey)
                }
              }}
              className={cn(
                "group relative flex min-w-0 flex-col gap-1 p-1.5 text-left transition-colors sm:p-2",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                !isLastColumn && "border-r border-border",
                !isLastRow && "border-b border-border",
                !cell.isCurrentMonth && "bg-muted/25 text-muted-foreground/60",
                cell.isCurrentMonth && "bg-card hover:bg-muted/20",
                isSelected && "bg-accent/45"
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={cn(
                    "inline-flex size-6 items-center justify-center rounded-full text-xs font-medium",
                    isToday
                      ? "bg-primary font-semibold text-primary-foreground"
                      : cell.isCurrentMonth
                        ? "text-foreground"
                        : "text-muted-foreground/60"
                  )}
                >
                  {cell.dayNumber}
                </span>
              </div>

              {/* Desktop / tablet event pills */}
              <div className="hidden min-w-0 flex-col gap-1 sm:flex">
                {visibleItems.map((item) => {
                  const variantStyle = EVENT_VARIANT_CLASSES[item.variant]
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        onSelectItem(item)
                      }}
                      className={cn(
                        "flex w-full min-w-0 items-center justify-between gap-1.5 rounded-md border px-1.5 py-0.5 text-left text-[11px] font-medium transition-colors",
                        variantStyle.pill,
                        item.isCanceled && "line-through opacity-65"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            variantStyle.dot
                          )}
                        />
                        <span className="truncate">{item.title}</span>
                      </span>
                      <span className="shrink-0 text-[10px] tabular-nums opacity-75">
                        {item.timeLabel}
                      </span>
                    </button>
                  )
                })}

                {hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      onShowMoreForDay(cell.dateKey)
                    }}
                    className="px-1 text-left text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    mais {hiddenCount}...
                  </button>
                )}
              </div>

              {/* Mobile compact dots */}
              {dayItems.length > 0 && (
                <div className="mt-auto flex flex-wrap items-center gap-1 sm:hidden">
                  {dayItems.slice(0, 3).map((item) => (
                    <span
                      key={item.id}
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 rounded-full",
                        EVENT_VARIANT_CLASSES[item.variant].dot
                      )}
                    />
                  ))}
                  {dayItems.length > 3 && (
                    <span className="text-[10px] font-medium text-muted-foreground">
                      +{dayItems.length - 3}
                    </span>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
