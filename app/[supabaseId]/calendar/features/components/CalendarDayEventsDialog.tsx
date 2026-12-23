"use client"

import * as React from "react"
import { CalendarDays } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { formatIntimezone, parseDateKeyToUtc } from "@/lib/dates"
import { cn } from "@/lib/utils"
import { useCalendarContext } from "../context/CalendarContext"
import type { CalendarDisplayItem } from "../context/CalendarTypes"
import { EVENT_VARIANT_CLASSES } from "../utils/calendarHelpers"

type CalendarDayEventsDialogProps = {
  dateKey: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectItem: (item: CalendarDisplayItem) => void
}

export function CalendarDayEventsDialog({
  dateKey,
  open,
  onOpenChange,
  onSelectItem,
}: CalendarDayEventsDialogProps) {
  const { tz, itemsByDateKey, setSelectedDateKey, setViewMode } =
    useCalendarContext()

  const dayItems = dateKey ? (itemsByDateKey.get(dateKey) ?? []) : []
  const formattedDay = React.useMemo(() => {
    if (!dateKey) return ""
    return formatIntimezone(
      parseDateKeyToUtc(dateKey, tz),
      "EEEE, dd 'de' MMMM 'de' yyyy",
      tz
    )
  }, [dateKey, tz])

  if (!dateKey) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="capitalize">{formattedDay}</DialogTitle>
          <DialogDescription>
            {dayItems.length}{" "}
            {dayItems.length === 1
              ? "compromisso agendado"
              : "compromissos agendados"}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-1 flex-col gap-2 overflow-y-auto py-1">
          {dayItems.map((item) => {
            const variantStyle = EVENT_VARIANT_CLASSES[item.variant]
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  onSelectItem(item)
                }}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors",
                  variantStyle.pill,
                  item.isCanceled && "line-through opacity-65"
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      variantStyle.dot
                    )}
                  />
                  <span className="truncate">{item.title}</span>
                </span>
                <span className="shrink-0 tabular-nums opacity-75">
                  {item.timeLabel}
                </span>
              </button>
            )
          })}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            className="max-lg:h-11"
            onClick={() => {
              setSelectedDateKey(dateKey)
              setViewMode("day")
              onOpenChange(false)
            }}
          >
            <CalendarDays data-icon="inline-start" />
            Abrir visão diária
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="max-lg:h-11"
            onClick={() => onOpenChange(false)}
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
