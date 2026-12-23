"use client";

import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/reui/table";
import type { CommissionEntry } from "../context/ComissoesTypes";
import { formatBRL, formatIsoDate, formatPercent } from "../utils/format";
import { CommissionInstallmentRail } from "./CommissionInstallmentRail";

type CommissionsTableProps = {
  entries: CommissionEntry[];
  onOpen: (entryId: string) => void;
};

function receivedLabel(entry: CommissionEntry): string {
  if (entry.isAdvanced) return "Tudo recebido";
  const received = entry.installments.filter((installment) => installment.status === "received").length;
  return `${received} de ${entry.installments.length}`;
}

function StatusBadges({ entry }: { entry: CommissionEntry }) {
  if (entry.isAdvanced) {
    return (
      <Badge variant="outline" className="border-semantic-info-border bg-semantic-info-surface text-semantic-info">
        Antecipada
      </Badge>
    );
  }
  if (entry.summary.overdueCount > 0) {
    return (
      <Badge variant="outline" className="border-semantic-danger-border bg-semantic-danger-surface text-semantic-danger">
        {entry.summary.overdueCount === 1 ? "1 atrasada" : `${entry.summary.overdueCount} atrasadas`}
      </Badge>
    );
  }
  return null;
}

function OpenButton({ entry, onOpen }: { entry: CommissionEntry; onOpen: (entryId: string) => void }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onOpen(entry.id);
      }}
      title={entry.clientName}
      className="max-w-full truncate text-left font-medium text-foreground outline-none transition-colors hover:text-primary focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
    >
      {entry.clientName}
    </button>
  );
}

export function CommissionsTable({ entries, onOpen }: CommissionsTableProps) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Cliente</TableHead>
              <TableHead>Vigência</TableHead>
              <TableHead className="text-right">Venda</TableHead>
              <TableHead className="text-right">%</TableHead>
              <TableHead className="text-right">Comissão</TableHead>
              <TableHead className="w-44">Parcelas</TableHead>
              <TableHead className="hidden xl:table-cell">SDR</TableHead>
              <TableHead className="hidden lg:table-cell">Closer</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((entry) => (
              <TableRow key={entry.id} className="cursor-pointer" onClick={() => onOpen(entry.id)}>
                <TableCell className="max-w-64">
                  <div className="flex min-w-0 flex-col gap-1">
                    <OpenButton entry={entry} onOpen={onOpen} />
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{entry.operadora}</span>
                      <StatusBadges entry={entry} />
                    </div>
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{formatIsoDate(entry.startDate)}</TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">{formatBRL(entry.saleAmount)}</TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">{formatPercent(entry.commissionPercent)}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">{formatBRL(entry.summary.gross)}</TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1.5">
                    <CommissionInstallmentRail installments={entry.installments} />
                    <span className="text-xs text-muted-foreground">{receivedLabel(entry)}</span>
                  </div>
                </TableCell>
                <TableCell className="hidden max-w-36 truncate xl:table-cell">{entry.sdr?.name ?? "Sem SDR"}</TableCell>
                <TableCell className="hidden max-w-36 truncate lg:table-cell">{entry.closer?.name ?? "Sem closer"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="flex flex-col gap-2 md:hidden" aria-label="Comissões">
        {entries.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              onClick={() => onOpen(entry.id)}
              className="flex w-full min-h-11 flex-col gap-3 rounded-xl border bg-card p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex w-full items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="truncate font-medium">{entry.clientName}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {entry.operadora} · {formatIsoDate(entry.startDate)}
                    <StatusBadges entry={entry} />
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="font-semibold tabular-nums">{formatBRL(entry.summary.gross)}</span>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </div>
              </div>
              <div className="flex w-full items-center gap-3">
                <CommissionInstallmentRail installments={entry.installments} className="flex-1" />
                <span className="shrink-0 text-xs text-muted-foreground">{receivedLabel(entry)}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
