"use client";

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/reui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

type NotificationsPaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  isLoading: boolean;
  onPageSizeChange: (nextSize: string) => void;
  onPageChange: (nextPage: number) => void;
};

export function NotificationsPagination({
  page,
  pageSize,
  total,
  totalPages,
  isLoading,
  onPageSizeChange,
  onPageChange,
}: NotificationsPaginationProps) {
  if (total <= 0) return null;

  return (
    <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>Itens por página</span>
        <Select value={String(pageSize)} onValueChange={onPageSizeChange}>
          <SelectTrigger className="w-20 max-lg:h-11" aria-label="Itens por página">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAGE_SIZE_OPTIONS.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="tabular-nums">
          Página {page} de {totalPages} · {total}{" "}
          {total === 1 ? "notificação" : "notificações"}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-9 max-lg:size-11"
          aria-label="Primeira página"
          disabled={page <= 1 || isLoading}
          onClick={() => onPageChange(1)}
        >
          <ChevronsLeft className="size-4" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-9 max-lg:size-11"
          aria-label="Página anterior"
          disabled={page <= 1 || isLoading}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-9 max-lg:size-11"
          aria-label="Próxima página"
          disabled={page >= totalPages || isLoading}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="size-4" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-9 max-lg:size-11"
          aria-label="Última página"
          disabled={page >= totalPages || isLoading}
          onClick={() => onPageChange(totalPages)}
        >
          <ChevronsRight className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}
