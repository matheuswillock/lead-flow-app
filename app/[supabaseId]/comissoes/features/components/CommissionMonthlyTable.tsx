"use client";

import type { MonthlySummaryRow } from "@/lib/commissions/commissionSchedule";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/reui/table";
import { cn } from "@/lib/utils";
import { formatBRL, formatMonthLong, formatPercent } from "../utils/format";

type CommissionMonthlyTableProps = {
  rows: MonthlySummaryRow[];
  currentMonthKey: string;
};

function sum(rows: MonthlySummaryRow[], key: "gross" | "firstInstallment" | "received" | "pending"): number {
  return rows.reduce((total, row) => total + Math.round(row[key] * 100), 0) / 100;
}

/** Resumo por mês de vigência. Meses sem venda ficam esmaecidos para o ano ler de uma vez. */
export function CommissionMonthlyTable({ rows, currentMonthKey }: CommissionMonthlyTableProps) {
  const salesCount = rows.reduce((total, row) => total + row.salesCount, 0);
  const weightedPercent = salesCount
    ? rows.reduce((total, row) => total + row.averagePercent * row.salesCount, 0) / salesCount
    : 0;

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <Table className="min-w-[640px]">
        <TableHeader>
          <TableRow>
            <TableHead>Mês da vigência</TableHead>
            <TableHead className="text-right">Vendas</TableHead>
            <TableHead className="text-right">Comissão bruta</TableHead>
            <TableHead className="text-right">1ª parcela</TableHead>
            <TableHead className="text-right">Recebido</TableHead>
            <TableHead className="text-right">A receber</TableHead>
            <TableHead className="text-right">% médio</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const isEmpty = row.salesCount === 0;
            return (
              <TableRow
                key={row.monthKey}
                className={cn(isEmpty && "text-muted-foreground")}
                aria-current={row.monthKey === currentMonthKey ? "date" : undefined}
              >
                <TableCell className="capitalize">
                  <span className={cn(row.monthKey === currentMonthKey && "font-semibold text-foreground")}>
                    {formatMonthLong(row.monthKey)}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{row.salesCount}</TableCell>
                <TableCell className="text-right tabular-nums">{isEmpty ? "–" : formatBRL(row.gross)}</TableCell>
                <TableCell className="text-right tabular-nums">{isEmpty ? "–" : formatBRL(row.firstInstallment)}</TableCell>
                <TableCell className="text-right tabular-nums">{isEmpty ? "–" : formatBRL(row.received)}</TableCell>
                <TableCell className="text-right tabular-nums">{isEmpty ? "–" : formatBRL(row.pending)}</TableCell>
                <TableCell className="text-right tabular-nums">{isEmpty ? "–" : formatPercent(row.averagePercent)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
        <TableFooter>
          <TableRow className="font-semibold">
            <TableCell>Total do ano</TableCell>
            <TableCell className="text-right tabular-nums">{salesCount}</TableCell>
            <TableCell className="text-right tabular-nums">{formatBRL(sum(rows, "gross"))}</TableCell>
            <TableCell className="text-right tabular-nums">{formatBRL(sum(rows, "firstInstallment"))}</TableCell>
            <TableCell className="text-right tabular-nums">{formatBRL(sum(rows, "received"))}</TableCell>
            <TableCell className="text-right tabular-nums">{formatBRL(sum(rows, "pending"))}</TableCell>
            <TableCell className="text-right tabular-nums">{salesCount ? formatPercent(Math.round(weightedPercent * 100) / 100) : "–"}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}
