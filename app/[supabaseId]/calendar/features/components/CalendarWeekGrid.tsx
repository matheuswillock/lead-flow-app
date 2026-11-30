"use client"

import * as React from "react"
import { formatIntimezone, getMinutesInTz, nowInTz } from "@/lib/dates"
import { cn } from "@/lib/utils"
import { useCalendarContext } from "../context/CalendarContext"
import type { CalendarDisplayItem } from "../context/CalendarTypes"
import {
  EVENT_VARIANT_CLASSES,
  getWeekGridDays,
} from "../utils/calendarHelpers"

const HOUR_HEIGHT = 56
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)

type CalendarWeekGridProps = {
  onSelectItem: (item: CalendarDisplayItem) => void
}

function layoutDayEvents(items: CalendarDisplayItem[]) {
  const sorted = [...items].sort((a, b) => a.startMinutes - b.startMinutes)
  const columns: CalendarDisplayItem[][] = []
  const placement = new Map<string, { col: number; totalCols: number }>()

  for (const item of sorted) {
    let placedCol = -1
    for (let c = 0; c < columns.length; c++) {
      const lastInCol = columns[c][columns[c].length - 1]
      if (lastInCol.endMinutes <= item.startMinutes) {
        columns[c].push(item)
        placedCol = c
        break
      }
    }
    if (placedCol === -1) {
      columns.push([item])
      placedCol = columns.length - 1
    }
    placement.set(item.id, { col: placedCol, totalCols: 1 })
  }

  const totalCols = Math.max(1, columns.length)
  for (const [id, info] of placement.entries()) {
    placement.set(id, { col: info.col, totalCols })
  }
  return placement
}

export function CalendarWeekGrid({ onSelectItem }: CalendarWeekGridProps) {
  const {
    anchorDate,
    selectedDateKey,
    todayKey,
    tz,
    itemsByDateKey,
    setSelectedDateKey,
  } = useCalendarContext()

  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null)
  const days = React.useMemo(
    () => getWeekGridDays(anchorDate, tz),
    [anchorDate, tz]
  )

  const [nowMinutes, setNowMinutes] = React.useState(() =>
    getMinutesInTz(nowInTz(tz), tz)
  )

  React.useEffect(() => {
    const update = () => setNowMinutes(getMinutesInTz(nowInTz(tz), tz))
    update()
    const interval = window.setInterval(update, 60_000)
    return () => window.clearInterval(interval)
  }, [tz])

  React.useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 8 * HOUR_HEIGHT
    }
  }, [])

  const isCurrentWeek = days.some((d) => d.dateKey === todayKey)
  const currentTimeTop = (nowMinutes / 60) * HOUR_HEIGHT
  const currentTimeLabel = React.useMemo(() => {
    const h = Math.floor(nowMinutes / 60)
    const m = nowMinutes % 60
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
  }, [nowMinutes])

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-t border-border">
      <div
        ref={scrollContainerRef}
        className="no-scrollbar flex-1 overflow-auto"
      >
        <div className="min-w-[680px]">
          {/* Sticky Week Day Header */}
          <div className="sticky top-0 z-10 grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-border bg-card">
            <div className="border-r border-border py-2.5 text-center text-[11px] font-medium text-muted-foreground">
              Hora
            </div>
            {days.map((day, idx) => {
              const isToday = day.dateKey === todayKey
              const isSelected = day.dateKey === selectedDateKey
              const weekdayLabel = formatIntimezone(day.date, "EEE", tz).replace(".", "")

              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(day.dateKey)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors hover:bg-muted/30",
                    idx < 6 && "border-r border-border",
                    isSelected && "bg-accent/40"
                  )}
                >
                  <span className="capitalize text-muted-foreground">
                    {weekdayLabel}
                  </span>
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-full font-semibold",
                      isToday
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground"
                    )}
                  >
                    {day.dayNumber}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Time Grid Body */}
          <div
            className="relative grid grid-cols-[64px_repeat(7,minmax(0,1fr))]"
            style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
          >
            {/* Time Gutter */}
            <div className="relative border-r border-border bg-card">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  className="relative border-b border-border/60 pr-2 text-right"
                  style={{ height: `${HOUR_HEIGHT}px` }}
                >
                  <span className="relative -top-2 text-[11px] tabular-nums text-muted-foreground">
                    {`${String(hour).padStart(2, "0")}:00`}
                  </span>
                </div>
              ))}
            </div>

            {/* Day Columns */}
            {days.map((day, dayIdx) => {
              const dayItems = itemsByDateKey.get(day.dateKey) ?? []
              const placement = layoutDayEvents(dayItems)
              const isToday = day.dateKey === todayKey

              return (
                <div
                  key={day.dateKey}
                  className={cn(
                    "relative",
                    dayIdx < 6 && "border-r border-border",
                    isToday && "bg-primary/[0.02]"
                  )}
                >
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="border-b border-border/60"
                      style={{ height: `${HOUR_HEIGHT}px` }}
                    />
                  ))}

                  {dayItems.map((item) => {
                    const top = (item.startMinutes / 60) * HOUR_HEIGHT
                    const durationMinutes = Math.max(
                      25,
                      item.endMinutes - item.startMinutes
                    )
                    const height = Math.max(
                      24,
                      (durationMinutes / 60) * HOUR_HEIGHT
                    )
                    const info = placement.get(item.id) ?? {
                      col: 0,
                      totalCols: 1,
                    }
                    const widthPct = 100 / info.totalCols
                    const leftPct = info.col * widthPct
                    const variantStyle = EVENT_VARIANT_CLASSES[item.variant]

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectItem(item)}
                        style={{
                          top: `${top + 1}px`,
                          height: `${height - 2}px`,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                        }}
                        className={cn(
                          "absolute flex flex-col overflow-hidden rounded-md border px-2 py-1 text-left transition-colors",
                          variantStyle.block,
                          item.isCanceled && "line-through opacity-65"
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[11px] font-semibold leading-tight">
                            {item.title}
                          </span>
                          <span
                            aria-hidden="true"
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              variantStyle.dot
                            )}
                          />
                        </div>
                        <span className="text-[10px] tabular-nums opacity-75">
                          {item.timeLabel}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )
            })}

            {/* Current Time Indicator */}
            {isCurrentWeek && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                style={{ top: `${currentTimeTop}px` }}
              >
                <span className="w-16 pr-1.5 text-right text-[10px] font-semibold tabular-nums text-primary">
                  {currentTimeLabel}
                </span>
                <div className="relative flex flex-1 items-center">
                  <span className="-ml-1 size-2 rounded-full bg-primary" />
                  <div className="h-[1.5px] flex-1 bg-primary" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
