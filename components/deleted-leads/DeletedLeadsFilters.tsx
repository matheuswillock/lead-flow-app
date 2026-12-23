"use client"

import { useEffect, useId, useRef, useState } from "react"
import { ListFilter, X } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/reui/sheet"
import { DELETED_LEAD_SHEET_CLOSE_CLASS } from "./deletedLeadSheetClasses"
import type { DeletedLeadPeopleOptions } from "./deletedLeadTypes"

/** Um só estilo para todos os rótulos da barra e do painel de filtros (datas e selects). */
const FILTER_LABEL_CLASS = "text-xs font-medium text-muted-foreground"
/** Campos com a mesma altura: 40 px no desktop (como o select), 44 px no toque. */
const FILTER_FIELD_CLASS = "h-10 max-lg:h-11"

/** Valores dos filtros como a tela os guarda. Vazio = sem filtro. */
export type DeletedLeadFilterValues = {
  q: string
  from: string
  to: string
  deletedBy: string
  sdr: string
  closer: string
  status: string
  source: string
  expiresInDays: number | null
}

export type DeletedLeadFilterOptionList = ReadonlyArray<{ value: string; label: string }>

export type DeletedLeadsFiltersProps = {
  values: DeletedLeadFilterValues
  people: DeletedLeadPeopleOptions
  statusOptions: DeletedLeadFilterOptionList
  sourceOptions: DeletedLeadFilterOptionList
  expiryOptions: ReadonlyArray<{ value: number; label: string }>
  activeCount: number
  onChange: <K extends keyof DeletedLeadFilterValues>(key: K, value: DeletedLeadFilterValues[K]) => void
  onClearAll: () => void
}

/** Sentinela do Radix Select: ele não aceita valor vazio, então "Todos" usa este valor. */
const ALL_VALUE = "__todos__"
const SEARCH_DEBOUNCE_MS = 350

export function DeletedLeadsFilters(props: DeletedLeadsFiltersProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-64 flex-1">
          <DeletedLeadSearchField value={props.values.q} onChange={(q) => props.onChange("q", q)} />
        </div>
        <div className="hidden flex-wrap items-center gap-2 md:flex">
          <DeletedLeadFilterFields {...props} />
        </div>
        <MobileFiltersSheet {...props} />
      </div>
      {props.activeCount > 0 ? (
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">
            {props.activeCount === 1 ? "1 filtro aplicado" : `${props.activeCount} filtros aplicados`}
          </span>
          <Button type="button" variant="ghost" size="sm" className="max-lg:h-11" onClick={props.onClearAll}>
            <X data-icon="inline-start" aria-hidden="true" />
            Limpar filtros
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function MobileFiltersSheet(props: DeletedLeadsFiltersProps) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className="md:hidden max-lg:h-11">
          <ListFilter data-icon="inline-start" aria-hidden="true" />
          Filtros
          {props.activeCount > 0 ? <span className="tabular-nums">({props.activeCount})</span> : null}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className={`max-h-[85vh] overflow-y-auto ${DELETED_LEAD_SHEET_CLOSE_CLASS}`}>
        <SheetHeader className="text-left">
          <SheetTitle>Filtros</SheetTitle>
          <SheetDescription>Combine quantos filtros quiser.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4 pt-4 pb-6">
          <DeletedLeadFilterFields {...props} stacked />
        </div>
      </SheetContent>
    </Sheet>
  )
}

type DeletedLeadFilterFieldsProps = DeletedLeadsFiltersProps & { stacked?: boolean }

function DeletedLeadFilterFields({ values, people, statusOptions, sourceOptions, expiryOptions, onChange, stacked }: DeletedLeadFilterFieldsProps) {
  const fromId = useId()
  const toId = useId()
  const fieldClass = stacked ? "flex flex-col gap-1.5" : "flex flex-col gap-1"
  return (
    <>
      <div className={`${fieldClass} ${stacked ? "" : "w-40"}`}>
        <Label htmlFor={fromId} className={FILTER_LABEL_CLASS}>Excluído de</Label>
        <Input
          id={fromId}
          type="date"
          value={values.from}
          max={values.to || undefined}
          className={FILTER_FIELD_CLASS}
          onChange={(event) => onChange("from", event.target.value)}
        />
      </div>
      <div className={`${fieldClass} ${stacked ? "" : "w-40"}`}>
        <Label htmlFor={toId} className={FILTER_LABEL_CLASS}>Excluído até</Label>
        <Input
          id={toId}
          type="date"
          value={values.to}
          min={values.from || undefined}
          className={FILTER_FIELD_CLASS}
          onChange={(event) => onChange("to", event.target.value)}
        />
      </div>
      <FilterSelect label="Excluído por" value={values.deletedBy} options={people.deletedBy.map(toOption)} onChange={(value) => onChange("deletedBy", value)} />
      <FilterSelect label="SDR" value={values.sdr} options={people.sdr.map(toOption)} onChange={(value) => onChange("sdr", value)} />
      <FilterSelect label="Closer" value={values.closer} options={people.closer.map(toOption)} onChange={(value) => onChange("closer", value)} />
      <FilterSelect label="Status" value={values.status} options={statusOptions} onChange={(value) => onChange("status", value)} />
      <FilterSelect label="Origem" value={values.source} options={sourceOptions} onChange={(value) => onChange("source", value)} />
      <FilterSelect
        label="Prazo"
        value={values.expiresInDays === null ? "" : String(values.expiresInDays)}
        options={expiryOptions.map((option) => ({ value: String(option.value), label: option.label }))}
        onChange={(value) => onChange("expiresInDays", value === "" ? null : (Number(value) as number))}
      />
    </>
  )
}

function toOption(option: { id: string; name: string }) {
  return { value: option.id, label: option.name }
}

type FilterSelectProps = {
  label: string
  value: string
  options: DeletedLeadFilterOptionList
  onChange: (value: string) => void
}

/** Select com "Todos" como primeiro item; a escolha vazia vira o sentinela e volta para "" ao sair. */
function FilterSelect({ label, value, options, onChange }: FilterSelectProps) {
  const triggerId = useId()
  return (
    <div className="flex min-w-40 flex-col gap-1">
      <Label htmlFor={triggerId} className={FILTER_LABEL_CLASS}>{label}</Label>
      <Select
        value={value === "" ? ALL_VALUE : value}
        onValueChange={(next) => onChange(next === ALL_VALUE ? "" : next)}
      >
        <SelectTrigger id={triggerId} className="w-full max-lg:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_VALUE}>Todos</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** Busca com atraso: a URL só muda quando a pessoa para de digitar. */
function DeletedLeadSearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  /** Último valor que este campo mandou: quando a URL o devolve, o que foi digitado depois não se perde. */
  const lastSentRef = useRef(value)

  useEffect(() => {
    if (value === lastSentRef.current) return
    lastSentRef.current = value
    setDraft(value)
  }, [value])

  useEffect(() => {
    const next = draft.trim()
    if (next === lastSentRef.current) return
    const timer = window.setTimeout(() => {
      lastSentRef.current = next
      onChange(next)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [draft, onChange])

  return (
    <Input
      type="search"
      aria-label="Buscar"
      placeholder="Nome, código, e-mail ou telefone"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      className={FILTER_FIELD_CLASS}
    />
  )
}
