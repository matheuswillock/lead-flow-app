"use client"

import * as React from "react"
import { CalendarDays } from "lucide-react"
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatIntimezone, getMinutesInTz, nowInTz, parseDateKeyToUtc } from "@/lib/dates"
import { cn } from "@/lib/utils"
import { useCalendarContext } from "../context/CalendarContext"
import type { CalendarDisplayItem } from "../context/CalendarTypes"
import { EVENT_VARIANT_CLASSES } from "../utils/calendarHelpers"

const HOUR_HEIGHT = 60
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)

type CalendarDayGridProps = {
  onSelectItem: (item: CalendarDisplayItem) => void
  onOpenSchedulePicker: () => void
}

export function CalendarDayGrid({
  onSelectItem,
  onOpenSchedulePicker,
}: CalendarDayGridProps) {
  const { selectedDateKey, todayKey, tz, itemsByDateKey } = useCalendarContext()
  const scrollRef = React.useRef<HTMLDivElement | null>(null)
  const dayItems = itemsByDateKey.get(selectedDateKey) ?? []
  const isToday = selectedDateKey === todayKey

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
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 8 * HOUR_HEIGHT
    }
  }, [selectedDateKey])

  const dayDate = React.useMemo(
    () => parseDateKeyToUtc(selectedDateKey, tz),
    [selectedDateKey, tz]
  )
  const dayHeader = React.useMemo(
    () => formatIntimezone(dayDate, "EEEE, dd 'de' MMMM", tz),
    [dayDate, tz]
  )

  const currentTimeTop = (nowMinutes / 60) * HOUR_HEIGHT
  const currentTimeLabel = `${String(Math.floor(nowMinutes / 60)).padStart(2, "0")}:${String(
    nowMinutes % 60
  ).padStart(2, "0")}`

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-t border-border">
      {/* Day Subheader */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/20 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold capitalize text-foreground">
            {dayHeader}
          </span>
          {isToday && <Badge variant="default">Hoje</Badge>}
        </div>
        <span className="text-xs text-muted-foreground">
          {dayItems.length}{" "}
          {dayItems.length === 1 ? "compromisso" : "compromissos"}
        </span>
      </div>

      {dayItems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <CalendarDays className="size-8 text-muted-foreground/60" />
          <p className="text-sm text-muted-foreground">
            Nenhuma agenda, tarefa ou lembrete para este dia.
          </p>
          <ReadOnlyActionGuard>
            <Button
              type="button"
              variant="outline"
              className="max-lg:h-11"
              onClick={onOpenSchedulePicker}
            >
              Agendar nova reunião
            </Button>
          </ReadOnlyActionGuard>
        </div>
      ) : (
        <div ref={scrollRef} className="no-scrollbar flex-1 overflow-y-auto">
          <div
            className="relative grid grid-cols-[64px_minmax(0,1fr)]"
            style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
          >
            {/* Time Gutter */}
            <div className="border-r border-border bg-card">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  className="border-b border-border/60 pr-2 text-right"
                  style={{ height: `${HOUR_HEIGHT}px` }}
                >
                  <span className="relative -top-2 text-[11px] tabular-nums text-muted-foreground">
                    {`${String(hour).padStart(2, "0")}:00`}
                  </span>
                </div>
              ))}
            </div>

            {/* Single Day Column */}
            <div className="relative">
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
                  30,
                  item.endMinutes - item.startMinutes
                )
                const height = Math.max(
                  32,
                  (durationMinutes / 60) * HOUR_HEIGHT
                )
                const variantStyle = EVENT_VARIANT_CLASSES[item.variant]

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectItem(item)}
                    style={{
                      top: `${top + 2}px`,
                      height: `${height - 4}px`,
                    }}
                    className={cn(
                      "absolute inset-x-2 flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left transition-colors",
                      variantStyle.block,
                      item.isCanceled && "line-through opacity-65"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          variantStyle.dot
                        )}
                      />
                      <span className="truncate text-xs font-semibold sm:text-sm">
                        {item.title}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs tabular-nums opacity-75">
                      {item.timeLabel}
                    </span>
                  </button>
                )
              })}
            </div>

            {isToday && (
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
      )}
    </div>
  )
}
