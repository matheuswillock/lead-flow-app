"use client"

// A tabela do RE UI não é compatível com o React Compiler (ver data-grid.tsx).
"use no memo"

import { useState } from "react"
import { useTable, type ColumnDef } from "@tanstack/react-table"
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import type { DirectoryUser } from "@/lib/teams/team-directory"

export const PAGE_SIZES = [10, 25, 50]

const COLUMNS: ColumnDef<DataGridFeatures, DirectoryUser>[] = [{ accessorKey: "name" }]

/** Se a lista encolher (remoção, filtro), volta para a última página que ainda existe. */
export function clampPageIndex(pageIndex: number, pageSize: number, total: number): number {
  return Math.min(pageIndex, Math.max(0, Math.ceil(total / pageSize) - 1))
}

/** Uma paginação só para a tabela do computador e os cartões do celular. */
export function usePagedUsers(users: DirectoryUser[]) {
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: PAGE_SIZES[0] })
  const { pageIndex, pageSize } = pagination
  const table = useTable({
    features: dataGridFeatures,
    columns: COLUMNS,
    data: users,
    getRowId: (user: DirectoryUser) => user.id,
    state: { pagination: { pageIndex: clampPageIndex(pageIndex, pageSize, users.length), pageSize } },
    onPaginationChange: setPagination,
    autoResetPageIndex: false,
  })
  return {
    table,
    pageUsers: table.getRowModel().rows.map((row) => row.original),
    resetPage: () => setPagination((current) => ({ ...current, pageIndex: 0 })),
  }
}
