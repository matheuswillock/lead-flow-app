"use client";

import { Search, X } from "lucide-react";
import { Button } from "@/components/reui/button";
import { Input } from "@/components/reui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select";
import { useComissoesContext } from "../context/ComissoesContext";
import {
  ALL_FILTER_VALUE,
  COMMISSION_STATUS_FILTER_LABELS,
  type CommissionStatusFilter,
} from "../context/ComissoesTypes";

export function CommissionFiltersBar() {
  const { filters, setFilter, clearFilters, hasActiveFilters, operadoras, overview } = useComissoesContext();
  const members = overview?.members ?? [];

  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
      <div className="relative lg:w-64">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          value={filters.search}
          onChange={(event) => setFilter("search", event.target.value)}
          placeholder="Buscar cliente"
          aria-label="Buscar cliente"
          className="h-11 pl-9 lg:h-9"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:flex-wrap">
        <Select value={filters.operadora} onValueChange={(value) => setFilter("operadora", value)}>
          <SelectTrigger className="h-11 w-full lg:h-9 lg:w-48" aria-label="Operadora">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER_VALUE}>Operadoras</SelectItem>
            {operadoras.map((operadora) => (
              <SelectItem key={operadora} value={operadora}>
                {operadora}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.sdrId} onValueChange={(value) => setFilter("sdrId", value)}>
          <SelectTrigger className="h-11 w-full lg:h-9 lg:w-40" aria-label="SDR">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER_VALUE}>SDRs</SelectItem>
            {members.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.closerId} onValueChange={(value) => setFilter("closerId", value)}>
          <SelectTrigger className="h-11 w-full lg:h-9 lg:w-40" aria-label="Closer">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER_VALUE}>Closers</SelectItem>
            {members.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.status}
          onValueChange={(value) => setFilter("status", value as CommissionStatusFilter)}
        >
          <SelectTrigger className="h-11 w-full lg:h-9 lg:w-52" aria-label="Situação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(COMMISSION_STATUS_FILTER_LABELS) as CommissionStatusFilter[]).map((status) => (
              <SelectItem key={status} value={status}>
                {COMMISSION_STATUS_FILTER_LABELS[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {hasActiveFilters ? (
        <Button type="button" variant="ghost" className="h-11 self-start lg:h-9" onClick={clearFilters}>
          <X data-icon="inline-start" />
          Limpar filtros
        </Button>
      ) : null}
    </div>
  );
}
