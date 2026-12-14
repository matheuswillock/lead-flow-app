import type {
  CommissionInstallmentState,
  CommissionInstallmentStatusValue,
  CommissionSummary,
  MonthlySummaryRow,
} from "@/lib/commissions/commissionSchedule";

export type CommissionPerson = { id: string; name: string };

export type CommissionInstallment = {
  id: string;
  number: number;
  percent: number;
  amount: number;
  dueMonthKey: string;
  status: CommissionInstallmentStatusValue;
  receivedAt: string | null;
  state: CommissionInstallmentState;
};

export type CommissionEntry = {
  id: string;
  leadFinalizedId: string | null;
  clientName: string;
  operadora: string;
  sdr: CommissionPerson | null;
  closer: CommissionPerson | null;
  origin: string | null;
  production: string | null;
  saleAmount: number;
  commissionPercent: number;
  startDate: string;
  isAdvanced: boolean;
  advanceFeePercent: number | null;
  notes: string | null;
  createdAt: string;
  summary: CommissionSummary;
  installments: CommissionInstallment[];
};

export type CommissionTeamMember = {
  id: string;
  name: string;
  isSdr: boolean;
  isCloser: boolean;
};

export type UncommissionedSale = {
  leadFinalizedId: string;
  clientName: string;
  operadora: string | null;
  saleAmount: number;
  startDate: string;
  sdrId: string | null;
  closerId: string | null;
};

export type CommissionKpis = {
  pending: number;
  received: number;
  gross: number;
  salesCount: number;
  overdueCount: number;
};

export type CommissionOverview = {
  year: number;
  currentMonthKey: string;
  kpis: CommissionKpis;
  entries: CommissionEntry[];
  monthly: MonthlySummaryRow[];
  members: CommissionTeamMember[];
  /** As mais recentes, até o limite da API. */
  uncommissionedSales: UncommissionedSale[];
  /** Total real de vendas do CRM sem comissão. */
  uncommissionedSalesTotal: number;
};

export type CommissionPayload = {
  clientName: string;
  operadora: string;
  sdrId: string | null;
  closerId: string;
  origin: string | null;
  production: string | null;
  saleAmount: number;
  commissionPercent: number;
  startDate: string;
  isAdvanced: boolean;
  advanceFeePercent: number | null;
  notes: string | null;
};

export type CreateCommissionPayload = CommissionPayload & { leadFinalizedId: string | null };

export type CommissionStatusFilter = "all" | "open" | "overdue" | "settled" | "advanced";

export type CommissionFilters = {
  search: string;
  operadora: string;
  sdrId: string;
  closerId: string;
  status: CommissionStatusFilter;
};

export const ALL_FILTER_VALUE = "all";

export const DEFAULT_COMMISSION_FILTERS: CommissionFilters = {
  search: "",
  operadora: ALL_FILTER_VALUE,
  sdrId: ALL_FILTER_VALUE,
  closerId: ALL_FILTER_VALUE,
  status: "all",
};

export const COMMISSION_STATUS_FILTER_LABELS: Record<CommissionStatusFilter, string> = {
  all: "Situação",
  open: "Com parcela a receber",
  overdue: "Com parcela atrasada",
  settled: "Quitadas",
  advanced: "Antecipadas",
};

export const INSTALLMENT_STATE_LABELS: Record<CommissionInstallmentState, string> = {
  received: "Recebida",
  overdue: "Atrasada",
  due: "Vence este mês",
  upcoming: "A vencer",
};

/** O que abre no painel de lançamento: nova comissão, venda do CRM ou edição. */
export type CommissionFormTarget =
  | { mode: "create"; sale?: UncommissionedSale }
  | { mode: "edit"; entry: CommissionEntry };
