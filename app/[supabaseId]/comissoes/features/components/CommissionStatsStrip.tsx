"use client";

import { Skeleton } from "@/components/reui/skeleton";
import { cn } from "@/lib/utils";
import type { CommissionKpis } from "../context/ComissoesTypes";
import { formatBRL } from "../utils/format";

type CommissionStatsStripProps = {
  kpis: CommissionKpis | null;
  isLoading: boolean;
};

function overdueHint(kpis: CommissionKpis): string | null {
  if (kpis.overdueCount === 0) return null;
  return kpis.overdueCount === 1 ? "1 parcela atrasada" : `${kpis.overdueCount} parcelas atrasadas`;
}

/** Faixa única com os quatro números do período, sem um card por número. */
export function CommissionStatsStrip({ kpis, isLoading }: CommissionStatsStripProps) {
  const items = [
    { key: "pending", label: "A receber", value: kpis ? formatBRL(kpis.pending) : "", hint: kpis ? overdueHint(kpis) : null },
    { key: "received", label: "Recebido", value: kpis ? formatBRL(kpis.received) : "", hint: null },
    { key: "gross", label: "Comissão bruta", value: kpis ? formatBRL(kpis.gross) : "", hint: null },
    { key: "sales", label: "Vendas", value: kpis ? String(kpis.salesCount) : "", hint: null },
  ];
  const showSkeleton = isLoading || !kpis;

  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-xl border bg-card lg:grid-cols-4">
      {items.map((item, index) => (
        <div
          key={item.key}
          className={cn(
            "flex min-w-0 flex-col gap-1 p-4",
            index % 2 === 1 && "border-l",
            index >= 2 && "border-t lg:border-t-0",
            index === 2 && "lg:border-l",
          )}
        >
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="flex min-w-0 flex-col gap-0.5">
            {showSkeleton ? (
              <Skeleton className="h-7 w-28" />
            ) : (
              <span className="truncate text-xl font-semibold tabular-nums sm:text-2xl">{item.value}</span>
            )}
            {item.hint && !showSkeleton ? (
              <span className="text-xs font-medium text-semantic-danger">{item.hint}</span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
