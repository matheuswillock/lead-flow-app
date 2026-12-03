import type { CommissionInstallmentStatusValue, InstallmentPlanItem } from "@/lib/commissions/commissionSchedule";

export class DuplicateCommissionSaleError extends Error {
  constructor() {
    super("Esta venda do CRM já tem comissão lançada.");
    this.name = "DuplicateCommissionSaleError";
  }
}

export type CommissionPerson = { id: string; name: string };

export type CommissionInstallmentRecord = {
  id: string;
  number: number;
  percent: number;
  amount: number;
  /** `AAAA-MM`. */
  dueMonthKey: string;
  status: CommissionInstallmentStatusValue;
  receivedAt: string | null;
};

export type CommissionEntryRecord = {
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
  /** Vigência `AAAA-MM-DD`. */
  startDate: string;
  isAdvanced: boolean;
  advanceFeePercent: number | null;
  notes: string | null;
  createdAt: string;
  installments: CommissionInstallmentRecord[];
};

export type CommissionWriteData = {
  clientName: string;
  operadora: string;
  sdrId: string | null;
  closerId: string;
  origin: string | null;
  production: string | null;
  saleAmount: number;
  commissionPercent: number;
  /** Vigência `AAAA-MM-DD`. */
  startDate: string;
  isAdvanced: boolean;
  advanceFeePercent: number | null;
  notes: string | null;
};

export type CommissionTeamMember = {
  id: string;
  name: string;
  isSdr: boolean;
  isCloser: boolean;
};

/** Venda finalizada no CRM ainda sem comissão lançada. */
export type UncommissionedSale = {
  leadFinalizedId: string;
  clientName: string;
  operadora: string | null;
  saleAmount: number;
  /** Vigência `AAAA-MM-DD`. */
  startDate: string;
  sdrId: string | null;
  closerId: string | null;
};

export interface ICommissionRepository {
  listByTeamAndYear(teamId: string, year: number): Promise<CommissionEntryRecord[]>;
  findById(teamId: string, entryId: string): Promise<CommissionEntryRecord | null>;
  create(input: {
    teamId: string;
    profileId: string;
    leadFinalizedId: string | null;
    data: CommissionWriteData;
    plan: InstallmentPlanItem[];
  }): Promise<CommissionEntryRecord>;
  /**
   * Regrava as parcelas a partir do novo plano. Parcela com o mesmo número que já
   * estava recebida continua recebida.
   */
  update(input: {
    teamId: string;
    entryId: string;
    profileId: string;
    data: CommissionWriteData;
    plan: InstallmentPlanItem[];
  }): Promise<CommissionEntryRecord | null>;
  delete(teamId: string, entryId: string): Promise<boolean>;
  setInstallmentReceived(input: {
    teamId: string;
    entryId: string;
    number: number;
    receivedAt: Date | null;
  }): Promise<CommissionEntryRecord | null>;
  listTeamMembers(teamId: string): Promise<CommissionTeamMember[]>;
  /** As mais recentes (até o limite) e o total real, para a tela dizer quando a lista foi cortada. */
  listUncommissionedSales(teamId: string): Promise<{ sales: UncommissionedSale[]; total: number }>;
  /** Venda do time que ainda não tem comissão; `null` se não existe, é de outro time ou já foi lançada. */
  findUncommissionedSale(teamId: string, leadFinalizedId: string): Promise<UncommissionedSale | null>;
}
