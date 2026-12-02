"use client";

import { Check, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useConfirmDelete } from "@/components/confirm-delete-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard";
import { cn } from "@/lib/utils";
import { INSTALLMENT_STATE_LABELS, type CommissionEntry } from "../context/ComissoesTypes";
import { formatBRL, formatIsoDate, formatMonthShort, formatPercent } from "../utils/format";
import { InstallmentStateDot } from "./CommissionInstallmentRail";

type CommissionDetailSheetProps = {
  entry: CommissionEntry | null;
  busyInstallment: string | null;
  isMutating: boolean;
  isReadOnly: boolean;
  onClose: () => void;
  onEdit: (entry: CommissionEntry) => void;
  onDelete: (entryId: string) => Promise<boolean>;
  onToggleInstallment: (entryId: string, installmentNumber: number, received: boolean) => Promise<void>;
};

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right">{value}</dd>
    </div>
  );
}

export function CommissionDetailSheet({
  entry,
  busyInstallment,
  isMutating,
  isReadOnly,
  onClose,
  onEdit,
  onDelete,
  onToggleInstallment,
}: CommissionDetailSheetProps) {
  const { confirmDelete, dialog } = useConfirmDelete();

  return (
    <Sheet open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        {entry ? (
          <>
            <SheetHeader className="border-b p-6 pr-12">
              <SheetTitle className="truncate">{entry.clientName}</SheetTitle>
              <SheetDescription>
                {entry.operadora} · vigência {formatIsoDate(entry.startDate)}
                {entry.leadFinalizedId ? " · venda do CRM" : ""}
              </SheetDescription>
            </SheetHeader>

            <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-6">
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border">
                <div className="flex flex-col gap-1 bg-card p-3">
                  <dt className="text-xs text-muted-foreground">A receber</dt>
                  <dd className="text-lg font-semibold tabular-nums">{formatBRL(entry.summary.pending)}</dd>
                </div>
                <div className="flex flex-col gap-1 bg-card p-3">
                  <dt className="text-xs text-muted-foreground">Recebido</dt>
                  <dd className="text-lg font-semibold tabular-nums">{formatBRL(entry.summary.received)}</dd>
                </div>
              </dl>

              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold">Parcelas</h3>
                  {entry.isAdvanced ? (
                    <Badge variant="outline" className="border-semantic-info-border bg-semantic-info-surface text-semantic-info">
                      Antecipada
                    </Badge>
                  ) : null}
                </div>
                <ol className="flex flex-col divide-y rounded-lg border">
                  {entry.installments.map((installment) => {
                    const busyKey = `${entry.id}:${installment.number}`;
                    const isBusy = busyInstallment === busyKey;
                    const isReceived = installment.status === "received";
                    return (
                      <li key={installment.number} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                        <InstallmentStateDot state={installment.state} />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="text-sm font-medium tabular-nums">
                            {installment.number}ª · {formatMonthShort(installment.dueMonthKey)} · {formatBRL(installment.amount)}
                          </span>
                          <span
                            className={cn(
                              "text-xs text-muted-foreground",
                              installment.state === "overdue" && "font-medium text-semantic-danger",
                            )}
                          >
                            {formatPercent(installment.percent)} · {INSTALLMENT_STATE_LABELS[installment.state]}
                            {installment.receivedAt && !entry.isAdvanced
                              ? ` em ${formatIsoDate(installment.receivedAt)}`
                              : ""}
                          </span>
                        </div>
                        {entry.isAdvanced ? null : (
                          <ReadOnlyActionGuard isReadOnly={isReadOnly}>
                            <Button
                              type="button"
                              size="sm"
                              variant={isReceived ? "ghost" : "outline"}
                              className="h-11 sm:h-9"
                              disabled={isMutating}
                              onClick={() => onToggleInstallment(entry.id, installment.number, !isReceived)}
                            >
                              {isReceived ? <RotateCcw data-icon="inline-start" /> : <Check data-icon="inline-start" />}
                              {isBusy ? "Salvando..." : isReceived ? "Desfazer" : "Marcar recebida"}
                            </Button>
                          </ReadOnlyActionGuard>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>

              <dl className="flex flex-col gap-2">
                <InfoRow label="Valor da venda" value={formatBRL(entry.saleAmount)} />
                <InfoRow label="Comissão" value={`${formatPercent(entry.commissionPercent)} · ${formatBRL(entry.summary.gross)}`} />
                {entry.isAdvanced ? (
                  <>
                    <InfoRow
                      label="Taxa da antecipação"
                      value={`${formatPercent(entry.advanceFeePercent ?? 0)} · -${formatBRL(entry.summary.advanceFee)}`}
                    />
                    <InfoRow label="Líquido" value={formatBRL(entry.summary.net)} />
                  </>
                ) : null}
                <Separator className="my-1" />
                <InfoRow label="SDR" value={entry.sdr?.name ?? "Sem SDR"} />
                <InfoRow label="Closer" value={entry.closer?.name ?? "Sem closer"} />
                {entry.origin ? <InfoRow label="Origem" value={entry.origin} /> : null}
                {entry.production ? <InfoRow label="Produção" value={entry.production} /> : null}
              </dl>

              {entry.notes ? (
                <p className="whitespace-pre-wrap rounded-lg bg-muted px-3 py-2 text-sm">{entry.notes}</p>
              ) : null}
            </div>

            <SheetFooter className="flex-row justify-between gap-2 border-t p-4">
              <ReadOnlyActionGuard isReadOnly={isReadOnly}>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 text-semantic-danger"
                  disabled={isMutating}
                  onClick={() =>
                    confirmDelete({
                      title: "Excluir comissão?",
                      description: `A comissão de ${entry.clientName} e as parcelas dela serão apagadas. Isso não altera a venda no CRM.`,
                      onConfirm: () => onDelete(entry.id),
                    })
                  }
                >
                  <Trash2 data-icon="inline-start" />
                  Excluir
                </Button>
              </ReadOnlyActionGuard>
              <ReadOnlyActionGuard isReadOnly={isReadOnly}>
                <Button type="button" variant="outline" className="h-11" disabled={isMutating} onClick={() => onEdit(entry)}>
                  <Pencil data-icon="inline-start" />
                  Editar
                </Button>
              </ReadOnlyActionGuard>
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
      {dialog}
    </Sheet>
  );
}
