"use client"

// A tabela do RE UI não é compatível com o React Compiler (ver data-grid.tsx).
"use no memo"

import { DataGrid } from "@/components/reui/data-grid/data-grid"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { PAGE_SIZES, type usePagedUsers } from "./usePagedUsers"

const LABELS = { labels: { goToPage: (page: number) => `Ir para a página ${page}` } }

type UsersPaginationProps = { table: ReturnType<typeof usePagedUsers>["table"]; total: number }

export function UsersPagination({ table, total }: UsersPaginationProps) {
  return (
    <nav
      aria-label="Paginação de usuários"
      className="border-t px-4 py-3 max-lg:[&_[role=combobox]]:h-11 max-lg:[&_button]:min-h-11 max-lg:[&_button]:min-w-11"
    >
      <DataGrid table={table} recordCount={total} i18n={LABELS}>
        <DataGridPagination
          sizes={PAGE_SIZES}
          moreLimit={3}
          rowsPerPageLabel="Usuários por página"
          info="{from} a {to} de {count}"
          previousPageLabel="Página anterior"
          nextPageLabel="Próxima página"
        />
      </DataGrid>
    </nav>
  )
}
