export function formatCurrency(value: number | null | undefined) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value ?? 0);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "N/A";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** Data só em números (16/12/2026), sem o nome do mês: cabe numa linha nos cartões estreitos. */
export function formatDateNumeric(value: string | null | undefined) {
  if (!value) return "N/A";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

const BILLING_TYPE_LABELS: Record<string, string> = {
  PIX: "PIX",
  CREDIT_CARD: "Cartão de crédito",
  BOLETO: "Boleto",
  UNDEFINED: "Não definido",
};

/** E5: `billingType` cru ("CREDIT_CARD") vira label PT-BR na UI. */
export function formatBillingType(value: string | null | undefined): string {
  if (!value) return "Não definido";
  return BILLING_TYPE_LABELS[value] ?? value;
}
