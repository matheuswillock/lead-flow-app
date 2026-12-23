"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { Filters, type FiltersProps } from "@/components/reui/filters/filters";
import type { FilterEditorRegistry } from "@/components/reui/filters/filters-editors";
import { Button } from "@/components/reui/button";
import { Input } from "@/components/reui/input";
import { cn } from "@/lib/utils";
import { DateRangeFilterEditor } from "./DateRangeFilterEditor";
import {
  HEADER_FILTER_LABELS,
  HEADER_FILTER_OPERATOR_LABELS,
} from "./filterPtBrLocale";

const HEADER_FILTER_EDITORS: FilterEditorRegistry = {
  "date-range": DateRangeFilterEditor,
};

export interface HeaderFiltersSearchConfig {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
  ariaLabel?: string;
}

export interface HeaderFiltersBarProps<V = unknown, O = unknown> {
  search?: HeaderFiltersSearchConfig;
  leadingSlot?: React.ReactNode;
  filters?: Omit<
    FiltersProps<V, O>,
    "labels" | "operatorLabels" | "variant" | "size" | "showClear"
  >;
  trailingSlot?: React.ReactNode;
  hasActiveFilters?: boolean;
  onClearAll?: () => void;
  clearLabel?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function HeaderFiltersBar<V = unknown, O = unknown>({
  search,
  leadingSlot,
  filters,
  trailingSlot,
  hasActiveFilters = false,
  onClearAll,
  clearLabel = "Limpar filtros",
  actions,
  className,
}: HeaderFiltersBarProps<V, O>) {
  return (
    <div
      className={cn(
        "flex w-full flex-col gap-2 lg:flex-row lg:items-start lg:justify-between",
        className
      )}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {search ? (
          <div className={cn("relative w-full sm:w-64", search.className)}>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id={search.id}
              value={search.value}
              onChange={(event) => search.onChange(event.target.value)}
              placeholder={search.placeholder}
              aria-label={search.ariaLabel ?? search.placeholder}
              className="h-8 pl-8 pr-8 text-sm max-lg:h-11 max-lg:pr-11"
            />
            {search.value ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Limpar busca"
                onClick={() => search.onChange("")}
                className="absolute right-0.5 top-1/2 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground max-lg:right-0 max-lg:size-11"
              >
                <X aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        ) : null}

        {leadingSlot}

        {filters ? (
          <Filters<V, O>
            {...filters}
            variant="basic"
            size="sm"
            showClear={false}
            allowRemoveRule={!onClearAll}
            labels={HEADER_FILTER_LABELS}
            operatorLabels={HEADER_FILTER_OPERATOR_LABELS}
            editors={{ ...HEADER_FILTER_EDITORS, ...filters.editors }}
            onBeforeQueryChange={(nextQuery, details) => {
              if (
                details.reason === "duplicate" &&
                (details.field?.data as { allowDuplicate?: boolean } | undefined)
                  ?.allowDuplicate === false
              ) {
                return false;
              }
              return filters.onBeforeQueryChange?.(nextQuery, details);
            }}
          />
        ) : null}

        {trailingSlot}

        {hasActiveFilters && onClearAll ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground max-lg:h-11"
            onClick={onClearAll}
          >
            <X data-icon="inline-start" />
            {clearLabel}
          </Button>
        ) : null}
      </div>

      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
