"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/reui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/reui/sheet";
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard";
import type { UncommissionedSale } from "../context/ComissoesTypes";
import { formatBRL, formatIsoDate } from "../utils/format";

type UncommissionedSalesSheetProps = {
  open: boolean;
  sales: UncommissionedSale[];
  /** Total real; maior que `sales.length` quando a API cortou a lista. */
  total: number;
  isReadOnly: boolean;
  onOpenChange: (open: boolean) => void;
  onLaunch: (sale: UncommissionedSale) => void;
};

export function UncommissionedSalesSheet({ open, sales, total, isReadOnly, onOpenChange, onLaunch }: UncommissionedSalesSheetProps) {
  const isTruncated = total > sales.length;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b p-6 pr-12">
          <SheetTitle>Vendas do CRM sem comissão</SheetTitle>
          <SheetDescription>
            Vendas finalizadas no CRM. Lance a comissão com os dados já preenchidos.
          </SheetDescription>
        </SheetHeader>
        {isTruncated ? (
          <p className="border-b bg-muted px-6 py-3 text-xs text-muted-foreground">
            Mostrando as {sales.length} mais recentes de {total}. Conforme você lança, as próximas aparecem aqui.
          </p>
        ) : null}
        <ul className="flex flex-1 flex-col divide-y overflow-y-auto">
          {sales.map((sale) => (
            <li key={sale.leadFinalizedId} className="flex items-center gap-3 px-6 py-4">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-sm font-medium">{sale.clientName}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {[sale.operadora ?? "Operadora não informada", formatBRL(sale.saleAmount), formatIsoDate(sale.startDate)].join(" · ")}
                </span>
              </div>
              <ReadOnlyActionGuard isReadOnly={isReadOnly}>
                <Button type="button" size="sm" variant="outline" className="h-11 sm:h-9" onClick={() => onLaunch(sale)}>
                  <Plus data-icon="inline-start" />
                  Lançar
                </Button>
              </ReadOnlyActionGuard>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
