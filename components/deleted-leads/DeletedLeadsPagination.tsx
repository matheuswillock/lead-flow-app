"use client"

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"

export type DeletedLeadsPaginationProps = {
  page: number
  pageSize: number
  pageSizeOptions: readonly number[]
  total: number
  totalPages: number
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}

/** Rodapé: total, linhas por página e navegação. Página atual sempre dentro de 1..totalPages. */
export function DeletedLeadsPagination({
  page,
  pageSize,
  pageSizeOptions,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
}: DeletedLeadsPaginationProps) {
  const isFirst = page <= 1
  const isLast = page >= totalPages

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {total === 1 ? "1 lead excluído" : `${total} leads excluídos`}
        {totalPages > 1 ? ` · página ${page} de ${totalPages}` : ""}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span id="deleted-leads-page-size-label">Linhas por página</span>
          <Select value={String(pageSize)} onValueChange={(value) => onPageSizeChange(Number(value))}>
            <SelectTrigger aria-labelledby="deleted-leads-page-size-label" className="w-20 max-lg:h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((option) => (
                <SelectItem key={option} value={String(option)}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <nav aria-label="Paginação" className="flex items-center gap-1">
          <Button type="button" variant="outline" size="icon" className="max-lg:size-11" disabled={isFirst} aria-label="Primeira página" onClick={() => onPageChange(1)}>
            <ChevronsLeft aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" size="icon" className="max-lg:size-11" disabled={isFirst} aria-label="Página anterior" onClick={() => onPageChange(page - 1)}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" size="icon" className="max-lg:size-11" disabled={isLast} aria-label="Próxima página" onClick={() => onPageChange(page + 1)}>
            <ChevronRight aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" size="icon" className="max-lg:size-11" disabled={isLast} aria-label="Última página" onClick={() => onPageChange(totalPages)}>
            <ChevronsRight aria-hidden="true" />
          </Button>
        </nav>
      </div>
    </div>
  )
}
