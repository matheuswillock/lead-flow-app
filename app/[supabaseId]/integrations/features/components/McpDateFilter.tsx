"use client"

import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { CalendarIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"
import { DateRangeSelectorField } from "@/components/date-range-selector-field"
import { Button } from "@/components/reui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/reui/popover"

type McpDateFilterProps = {
  label: string
  value: DateRange | undefined
  onChange: (range: DateRange | undefined) => void
}

function describe(range: DateRange | undefined): string {
  if (!range?.from) return "Qualquer data"
  const start = format(range.from, "dd/MM/yyyy", { locale: ptBR })
  if (!range.to) return start
  return `${start} – ${format(range.to, "dd/MM/yyyy", { locale: ptBR })}`
}

/** Filtro de período dos Membros: botão com o intervalo atual, calendário no popover e limpar. */
export function McpDateFilter({ label, value, onChange }: McpDateFilterProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="justify-start font-normal">
          <CalendarIcon className="mr-2 size-4" />
          {label}: {describe(value)}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <DateRangeSelectorField label={label} value={value} onChange={onChange} numberOfMonths={2} />
        {value?.from && (
          <div className="border-t p-2">
            <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => onChange(undefined)}>
              Limpar filtro
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
