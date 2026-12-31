"use client";

import { cn } from "@/lib/utils";

interface ImportProgressSummaryProps {
  mapped: number;
  total: number;
  /** Texto após a contagem, ex.: "campos mapeados". */
  label: string;
  /** Faixa de ponta a ponta logo abaixo do cabeçalho do modal, em vez de caixa. */
  fullBleed?: boolean;
}

export function ImportProgressSummary({
  mapped,
  total,
  label,
  fullBleed,
}: ImportProgressSummaryProps) {
  const percent = total > 0 ? Math.round((mapped / total) * 100) : 0;

  return (
    <div
      className={cn(
        "flex items-center gap-3.5 border-border bg-surface-1",
        fullBleed ? "shrink-0 border-b px-6 py-3" : "rounded-lg border px-3.5 py-2.5"
      )}
    >
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary to-primary/55 transition-[width] duration-300 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="whitespace-nowrap text-xs text-muted-foreground">
        <b className="font-semibold text-foreground">{mapped}</b> de {total} {label}
      </p>
    </div>
  );
}
