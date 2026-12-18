"use client";

import { ChevronDown } from "lucide-react";
import type { Table } from "@tanstack/react-table-v8";
import { Button } from "@/components/reui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu";
import type { DataTableColumnsToggleConfig } from "../types";

interface DataTableColumnToggleProps<TData> {
  table: Table<TData>;
  config: DataTableColumnsToggleConfig;
}

export function DataTableColumnToggle<TData>({ table, config }: DataTableColumnToggleProps<TData>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="max-lg:h-11!">
          {config.label} <ChevronDown className="ml-2 h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {table
          .getAllColumns()
          .filter((column) => column.getCanHide())
          .map((column) => {
            const label =
              (column.columnDef.meta as { label?: string } | undefined)?.label ?? column.id;
            return (
              <DropdownMenuCheckboxItem
                key={column.id}
                className="capitalize"
                checked={column.getIsVisible()}
                onCheckedChange={(value) => column.toggleVisibility(!!value)}
              >
                {label}
              </DropdownMenuCheckboxItem>
            );
          })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

