"use client";

import type { CommissionInstallmentState } from "@/lib/commissions/commissionSchedule";
import { cn } from "@/lib/utils";
import { INSTALLMENT_STATE_LABELS, type CommissionInstallment } from "../context/ComissoesTypes";
import { formatMonthShort, formatPercent } from "../utils/format";

export const INSTALLMENT_STATE_FILL: Record<CommissionInstallmentState, string> = {
  received: "bg-semantic-success",
  overdue: "bg-semantic-danger",
  due: "bg-semantic-warning",
  upcoming: "bg-muted-foreground/25",
};

type CommissionInstallmentRailProps = {
  installments: CommissionInstallment[];
  className?: string;
};

/** Trilho das parcelas: cada segmento tem a largura do seu percentual e a cor do seu estado. */
export function CommissionInstallmentRail({ installments, className }: CommissionInstallmentRailProps) {
  const description = installments
    .map(
      (installment) =>
        `Parcela ${installment.number}, ${formatPercent(installment.percent)}, ${formatMonthShort(installment.dueMonthKey)}: ${INSTALLMENT_STATE_LABELS[installment.state]}`,
    )
    .join(". ");

  return (
    <div className={cn("flex h-2 w-full min-w-24 gap-0.5", className)} role="img" aria-label={description}>
      {installments.map((installment) => (
        <span
          key={installment.number}
          className={cn("h-full rounded-full", INSTALLMENT_STATE_FILL[installment.state])}
          style={{ flexGrow: installment.percent, flexBasis: 0 }}
        />
      ))}
    </div>
  );
}

export function InstallmentStateDot({ state }: { state: CommissionInstallmentState }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", INSTALLMENT_STATE_FILL[state])} />;
}
