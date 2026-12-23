'use client';

import { Table } from "@tanstack/react-table-v8";
import { ChevronDown, X } from "lucide-react";
import { Button } from "@/components/reui/button";
import { Input } from "@/components/reui/input";
import { DataTableFacetedFilter } from "./data-table-faceted-filter";
import { DataTableDateFilter } from "./data-table-date-filter";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu";
import usePipelineContext from "../context/PipelineHook";

interface DataTableToolbarProps<TData> {
  table: Table<TData>;
  statusOptions: { label: string; value: string; }[];
  responsibleOptions: { label: string; value: string; }[];
  closerOptions: { label: string; value: string; }[];
}

export function DataTableToolbar<TData>({
  table,
  statusOptions,
  responsibleOptions,
  closerOptions,
}: DataTableToolbarProps<TData>) {
  const { onlyMeetingsHeld, setOnlyMeetingsHeld } = usePipelineContext();
  const isFiltered = table.getState().columnFilters.length > 0 || onlyMeetingsHeld;

  return (
    <div className="flex items-center justify-between">
      <div className="flex flex-1 items-center space-x-2">
        <Input
          placeholder="Filtrar por nome..."
          value={(table.getColumn("name")?.getFilterValue() as string) ?? ""}
          onChange={(event) =>
            table.getColumn("name")?.setFilterValue(event.target.value)
          }
          className="h-8 w-[150px] lg:w-[250px]"
        />
        {table.getColumn("status") && (
          <DataTableFacetedFilter
            column={table.getColumn("status")}
            title="Status"
            options={statusOptions}
          />
        )}
        {table.getColumn("assignedTo") && responsibleOptions.length > 0 && (
          <DataTableFacetedFilter
            column={table.getColumn("assignedTo")}
            title="Responsável"
            options={responsibleOptions}
          />
        )}
        {table.getColumn("closerId") && closerOptions.length > 0 && (
          <DataTableFacetedFilter
            column={table.getColumn("closerId")}
            title="Closer"
            options={closerOptions}
          />
        )}
        {table.getColumn("createdAt") && (
          <DataTableDateFilter
            column={table.getColumn("createdAt")}
            title="Data de Criação"
          />
        )}
        <Select
          value={onlyMeetingsHeld ? "held" : "all"}
          onValueChange={(value) => setOnlyMeetingsHeld(value === "held")}
        >
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="Reuniões" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            <SelectItem value="held">Realizadas</SelectItem>
          </SelectContent>
        </Select>
        {isFiltered && (
          <Button
            variant="ghost"
            onClick={() => {
              table.resetColumnFilters();
              setOnlyMeetingsHeld(false);
            }}
            className="h-8 px-2 lg:px-3"
          >
            Limpar
            <X className="ml-2 h-4 w-4" />
          </Button>
        )}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="h-8">
            Colunas <ChevronDown className="ml-2 h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {table
            .getAllColumns()
            .filter((column) => column.getCanHide())
            .map((column) => {
              const label =
                (column.columnDef.meta as { label?: string } | undefined)?.label ??
                column.id;
              return (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  className="capitalize"
                  checked={column.getIsVisible()}
                  onCheckedChange={(value) =>
                    column.toggleVisibility(!!value)
                  }
                >
                  {label}
                </DropdownMenuCheckboxItem>
              );
            })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}