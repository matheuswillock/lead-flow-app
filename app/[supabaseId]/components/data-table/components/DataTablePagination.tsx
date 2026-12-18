"use client";

import type { Table } from "@tanstack/react-table-v8";
import { Button } from "@/components/reui/button";

interface DataTablePaginationProps<TData> {
  table: Table<TData>;
  countText: (count: number) => string;
}

export function DataTablePagination<TData>({ table, countText }: DataTablePaginationProps<TData>) {
  return (
    <div className="flex items-center justify-end space-x-2 py-4">
      <div className="flex-1 text-sm text-muted-foreground">
        {countText(table.getFilteredRowModel().rows.length)}
      </div>
      <div className="space-x-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => table.previousPage()}
          disabled={!table.getCanPreviousPage()}
          className="max-lg:h-11!"
        >
          Anterior
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => table.nextPage()}
          disabled={!table.getCanNextPage()}
          className="max-lg:h-11!"
        >
          Próximo
        </Button>
      </div>
    </div>
  );
}

