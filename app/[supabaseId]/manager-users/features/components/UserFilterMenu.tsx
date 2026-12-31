"use client"

import { ListFilter } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"
import { cn } from "@/lib/utils"
import type { UserFilters } from "../utils/directoryUsers"

export type FilterGroup = { label: string; options: Array<{ value: string; label: string }> }
export type ToggleFilter = (key: keyof UserFilters, value: string) => void

type FilterOptionsProps = { filterKey: keyof UserFilters; group: FilterGroup; selected: string[]; onToggle: ToggleFilter }

function FilterOptions({ filterKey, group, selected, onToggle }: FilterOptionsProps) {
  return group.options.map((option) => (
    <DropdownMenuCheckboxItem
      key={option.value}
      className="max-lg:min-h-11"
      checked={selected.includes(option.value)}
      // Mantém o menu aberto para marcar várias opções de uma vez.
      onSelect={(event) => event.preventDefault()}
      onCheckedChange={() => onToggle(filterKey, option.value)}
    >
      {option.label}
    </DropdownMenuCheckboxItem>
  ))
}

/** Filtro no cabeçalho da coluna. */
export function ColumnFilter(props: FilterOptionsProps) {
  const isActive = props.selected.length > 0
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Filtrar por ${props.group.label.toLowerCase()}`}
          className={cn("text-muted-foreground", isActive && "bg-primary/10 text-primary")}
        >
          <ListFilter />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        <FilterOptions {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

type MobileFiltersProps = { groups: Record<keyof UserFilters, FilterGroup>; filters: UserFilters; onToggle: ToggleFilter }

/** Sem cabeçalho de tabela no celular, os mesmos filtros ficam em um botão só. */
export function MobileFilters({ groups, filters, onToggle }: MobileFiltersProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="icon" aria-label="Filtrar usuários" className="bg-card lg:hidden">
          <ListFilter />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {(Object.keys(groups) as Array<keyof UserFilters>).map((key) => (
          <div key={key} role="group" aria-label={groups[key].label}>
            <DropdownMenuLabel>{groups[key].label}</DropdownMenuLabel>
            <FilterOptions filterKey={key} group={groups[key]} selected={filters[key]} onToggle={onToggle} />
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
