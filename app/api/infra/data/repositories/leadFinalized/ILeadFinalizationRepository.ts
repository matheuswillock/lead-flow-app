import type { ContractType, Lead, LeadFinalized, LeadStatus, PortfolioSource, Prisma } from "@prisma/client";
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context";

export interface FinalizationLeadSnapshot {
  id: string;
  teamId: string | null;
  status: LeadStatus | null;
  createdAt: Date;
}

export interface FinalizeContractWrite {
  leadId: string;
  teamId: string;
  amount: number;
  startDateAt: Date;
  finalizedDateAt: Date;
  duration: number;
  contractType: ContractType;
  notes: string | null;
  closerId: string;
  operadora: string | null;
  productName: string | null;
  contractFileUrl: string | null;
  contractStoragePath: string | null;
  holder: {
    name: string;
    razaoSocial: string | null;
    birthDate: Date;
    document: string;
    cnpj: string | null;
  };
  dependents: { name: string; birthDate: Date; parentesco: string; document: string }[];
  activity: { body: string; payload: Prisma.InputJsonValue };
  portfolioSource: PortfolioSource;
}

export interface FinalizeContractRecord {
  leadFinalized: LeadFinalized;
  lead: Lead;
  portfolioId: string;
}

export interface ILeadFinalizationRepository {
  /** Lê o lead com o mínimo para finalizar; nunca devolve lead excluído (a extensão do Prisma esconde). */
  findLeadForFinalization(leadId: string): Promise<FinalizationLeadSnapshot | null>;

  /**
   * Grava venda, titular, dependentes, status do lead, atividade e carteira numa única transação,
   * com o autor autenticado (ou nulo) e a origem antes da primeira escrita.
   */
  finalizeContract(input: FinalizeContractWrite, audit: LeadAuditContext): Promise<FinalizeContractRecord>;
}
