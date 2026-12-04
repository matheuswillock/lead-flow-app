const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTHS_LONG = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

export function formatBRL(value: number): string {
  return brl.format(value);
}

export function formatPercent(value: number): string {
  return `${percent.format(value)}%`;
}

/** `2026-11` → `nov/26`. */
export function formatMonthShort(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  return `${MONTHS[Number(month) - 1]}/${year.slice(2)}`;
}

/** `2026-11` → `novembro`. */
export function formatMonthLong(monthKey: string): string {
  return MONTHS_LONG[Number(monthKey.split("-")[1]) - 1];
}

/** `2026-11-10` → `10/11/2026`. */
export function formatIsoDate(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

/** Aceita "1.500,50", "1500.5" ou "1500". Devolve `NaN` se não for número. */
export function parseDecimalInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return Number.NaN;
  const normalized = trimmed.includes(",")
    ? trimmed.replace(/\./g, "").replace(",", ".")
    : trimmed;
  return Number(normalized);
}

export function toDecimalInput(value: number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(".", ",");
}
