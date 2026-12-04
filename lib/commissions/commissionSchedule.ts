/**
 * Regras de comissão de venda de plano de saúde (tela Comissões).
 *
 * Cada 100% do percentual vira uma parcela: 280% = 100% + 100% + 80%. A 1ª parcela
 * vence no mês da vigência e as seguintes nos meses seguintes. Na antecipação, a
 * operadora paga tudo de uma vez descontando a taxa: o líquido conta como recebido.
 *
 * Funções puras, usadas pela API (gravação das parcelas) e pela tela (prévia ao vivo).
 * Os valores são calculados em centavos e devolvidos em reais com duas casas.
 */

export type CommissionInstallmentStatusValue = "pending" | "received";

export type CommissionInstallmentState = "received" | "overdue" | "due" | "upcoming";

export type InstallmentPlanItem = {
  number: number;
  percent: number;
  amount: number;
  /** Mês previsto no formato `AAAA-MM`. */
  dueMonthKey: string;
};

export type InstallmentPlanInput = {
  saleAmount: number;
  commissionPercent: number;
  /** Mês da vigência no formato `AAAA-MM`. */
  startMonthKey: string;
};

export type SummaryInstallment = {
  amount: number;
  status: CommissionInstallmentStatusValue;
  dueMonthKey: string;
};

export type CommissionSummaryInput = {
  isAdvanced: boolean;
  advanceFeePercent: number | null;
  installments: SummaryInstallment[];
};

export type CommissionSummary = {
  gross: number;
  advanceFee: number;
  net: number;
  received: number;
  pending: number;
  overdueCount: number;
  isSettled: boolean;
};

const FULL_INSTALLMENT_HUNDREDTHS = 100_00;
const MONTH_KEY_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;
const ISO_DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Recusa datas que o calendário não tem (ex.: 2026-02-31), que o `Date` empurraria para o mês seguinte. */
export function isRealCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  return new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
}

function toCents(value: number): number {
  return Math.round(value * 100);
}

function fromCents(cents: number): number {
  return cents / 100;
}

function toHundredths(percent: number): number {
  return Math.round(percent * 100);
}

export function isMonthKey(value: string): boolean {
  return MONTH_KEY_REGEX.test(value);
}

export function monthKeyFromIsoDate(isoDate: string): string {
  const monthKey = isoDate.slice(0, 7);
  if (!isMonthKey(monthKey)) {
    throw new Error(`Data inválida para mês de comissão: ${isoDate}`);
  }
  return monthKey;
}

export function addMonthsToKey(monthKey: string, months: number): string {
  const match = MONTH_KEY_REGEX.exec(monthKey);
  if (!match) throw new Error(`Mês inválido: ${monthKey}`);
  const zeroBased = Number(match[1]) * 12 + (Number(match[2]) - 1) + months;
  const year = Math.floor(zeroBased / 12);
  const month = (zeroBased % 12) + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** Divide o percentual em parcelas de no máximo 100% (em centésimos de ponto). */
export function splitCommissionPercent(commissionPercent: number): number[] {
  let remaining = toHundredths(commissionPercent);
  const parts: number[] = [];
  while (remaining > 0) {
    const part = Math.min(FULL_INSTALLMENT_HUNDREDTHS, remaining);
    parts.push(part);
    remaining -= part;
  }
  return parts.map((part) => part / 100);
}

export function calculateGrossCommission(saleAmount: number, commissionPercent: number): number {
  return fromCents(Math.round((toCents(saleAmount) * toHundredths(commissionPercent)) / 10_000));
}

export function calculateAdvanceAmounts(
  gross: number,
  advanceFeePercent: number,
): { feeAmount: number; net: number } {
  const grossCents = toCents(gross);
  const feeCents = Math.round((grossCents * toHundredths(advanceFeePercent)) / 10_000);
  return {
    feeAmount: fromCents(feeCents),
    net: fromCents(grossCents - feeCents),
  };
}

/**
 * Monta as parcelas. A última absorve o arredondamento para a soma bater com a
 * comissão bruta.
 */
export function buildInstallmentPlan(input: InstallmentPlanInput): InstallmentPlanItem[] {
  if (!isMonthKey(input.startMonthKey)) throw new Error(`Mês inválido: ${input.startMonthKey}`);
  if (input.saleAmount <= 0 || input.commissionPercent <= 0) return [];

  const saleCents = toCents(input.saleAmount);
  const grossCents = toCents(calculateGrossCommission(input.saleAmount, input.commissionPercent));
  const parts = splitCommissionPercent(input.commissionPercent);

  let allocatedCents = 0;
  return parts.map((percent, index) => {
    const isLast = index === parts.length - 1;
    const amountCents = isLast
      ? grossCents - allocatedCents
      : Math.round((saleCents * toHundredths(percent)) / 10_000);
    allocatedCents += amountCents;
    return {
      number: index + 1,
      percent,
      amount: fromCents(amountCents),
      dueMonthKey: addMonthsToKey(input.startMonthKey, index),
    };
  });
}

export function resolveInstallmentState(
  installment: Pick<SummaryInstallment, "status" | "dueMonthKey">,
  currentMonthKey: string,
  isAdvanced: boolean,
): CommissionInstallmentState {
  if (isAdvanced || installment.status === "received") return "received";
  if (installment.dueMonthKey < currentMonthKey) return "overdue";
  if (installment.dueMonthKey === currentMonthKey) return "due";
  return "upcoming";
}

export function summarizeCommission(
  input: CommissionSummaryInput,
  currentMonthKey: string,
): CommissionSummary {
  const grossCents = input.installments.reduce((sum, item) => sum + toCents(item.amount), 0);

  if (input.isAdvanced) {
    const { feeAmount, net } = calculateAdvanceAmounts(fromCents(grossCents), input.advanceFeePercent ?? 0);
    return {
      gross: fromCents(grossCents),
      advanceFee: feeAmount,
      net,
      received: net,
      pending: 0,
      overdueCount: 0,
      isSettled: true,
    };
  }

  let receivedCents = 0;
  let pendingCents = 0;
  let overdueCount = 0;
  for (const installment of input.installments) {
    if (installment.status === "received") {
      receivedCents += toCents(installment.amount);
      continue;
    }
    pendingCents += toCents(installment.amount);
    if (resolveInstallmentState(installment, currentMonthKey, false) === "overdue") overdueCount += 1;
  }

  return {
    gross: fromCents(grossCents),
    advanceFee: 0,
    net: fromCents(grossCents),
    received: fromCents(receivedCents),
    pending: fromCents(pendingCents),
    overdueCount,
    isSettled: input.installments.length > 0 && pendingCents === 0,
  };
}

export type MonthlySummaryEntry = CommissionSummaryInput & {
  startMonthKey: string;
  commissionPercent: number;
};

export type MonthlySummaryRow = {
  monthKey: string;
  salesCount: number;
  gross: number;
  firstInstallment: number;
  received: number;
  pending: number;
  averagePercent: number;
};

/** Resumo por mês de vigência, de janeiro a dezembro do ano pedido. */
export function buildMonthlySummary(
  entries: MonthlySummaryEntry[],
  year: number,
  currentMonthKey: string,
): MonthlySummaryRow[] {
  return Array.from({ length: 12 }, (_, index) => {
    const monthKey = `${year}-${String(index + 1).padStart(2, "0")}`;
    const monthEntries = entries.filter((entry) => entry.startMonthKey === monthKey);
    let grossCents = 0;
    let firstCents = 0;
    let receivedCents = 0;
    let pendingCents = 0;
    let percentHundredths = 0;

    for (const entry of monthEntries) {
      const summary = summarizeCommission(entry, currentMonthKey);
      grossCents += toCents(summary.gross);
      receivedCents += toCents(summary.received);
      pendingCents += toCents(summary.pending);
      firstCents += toCents(entry.installments[0]?.amount ?? 0);
      percentHundredths += toHundredths(entry.commissionPercent);
    }

    return {
      monthKey,
      salesCount: monthEntries.length,
      gross: fromCents(grossCents),
      firstInstallment: fromCents(firstCents),
      received: fromCents(receivedCents),
      pending: fromCents(pendingCents),
      averagePercent: monthEntries.length
        ? Math.round(percentHundredths / monthEntries.length) / 100
        : 0,
    };
  });
}

/** Mês corrente (`AAAA-MM`) no fuso informado. */
export function currentMonthKeyIn(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}

/** Ano corrente no fuso informado. */
export function currentYearIn(timeZone: string, now: Date = new Date()): number {
  return Number(currentMonthKeyIn(timeZone, now).slice(0, 4));
}
