"use client"

import type { DateRange } from "react-day-picker"
import { Calendar } from "@/components/reui/calendar"

type DateRangeSelectorFieldProps = {
  /** Nome acessível do calendário (ex.: "Período"). */
  label: string
  value: DateRange | undefined
  onChange: (range: DateRange | undefined) => void
  /** Sem intervalo: escolhe um dia só. */
  allowRange?: boolean
  /** Último dia selecionável (ex.: hoje). Dias depois dele ficam desabilitados. */
  maxDate?: Date
  /** Quantos meses aparecem lado a lado (calendário de intervalo costuma usar 2 no desktop). */
  numberOfMonths?: number
}

/**
 * Seletor de data/intervalo sobre o calendário do ReUI (`components/ui/calendar`): mantém setas de mês,
 * seletor de ano, dias desabilitados e idioma pt-BR do calendário original.
 */
export function DateRangeSelectorField({
  label,
  value,
  onChange,
  allowRange = true,
  maxDate,
  numberOfMonths = 1,
}: DateRangeSelectorFieldProps) {
  const currentYear = new Date().getFullYear()
  const endMonth = maxDate ?? new Date(currentYear + 10, 11)
  const disabled = maxDate ? { after: maxDate } : undefined

  if (!allowRange) {
    return (
      <Calendar
        aria-label={label}
        mode="single"
        selected={value?.from}
        onSelect={(day) => onChange(day ? { from: day, to: day } : undefined)}
        captionLayout="dropdown"
        startMonth={new Date(2000, 0)}
        endMonth={endMonth}
        disabled={disabled}
        numberOfMonths={numberOfMonths}
      />
    )
  }

  return (
    <Calendar
      aria-label={label}
      mode="range"
      selected={value}
      onSelect={(range) => onChange(range?.from ? range : undefined)}
      captionLayout="dropdown"
      startMonth={new Date(2000, 0)}
      endMonth={endMonth}
      disabled={disabled}
      numberOfMonths={numberOfMonths}
    />
  )
}
