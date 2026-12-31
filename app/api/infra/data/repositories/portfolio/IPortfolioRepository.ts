import type { ContractType, PortfolioSource, PortfolioStatus, Prisma } from "@prisma/client";
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context";
import type { PortfolioEntryRecord } from "./portfolioSelects";

export type { PortfolioEntryRecord } from "./portfolioSelects";

export type PortfolioFinalizedDetailRecord = {
  id: string;
  operadora: string | null;
  productName: string | null;
  amount: { toNumber(): number };
  startDateAt: Date;
  finalizedDateAt: Date;
  contractFileUrl: string | null;
  notes: string | null;
  contractType: ContractType;
  holder: {
    name: string;
    razaoSocial: string | null;
    birthDate: Date;
    document: string;
    cnpj: string | null;
  } | null;
  dependents: { id: string; name: string; birthDate: Date; parentesco: string; document: string | null }[];
  closer: {
    fullName: string | null;
    deletedAt: Date | null;
    teamMemberships: { teamId: string }[];
  } | null;
};

export type PortfolioAttachmentRecord = {
  id: string;
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  uploadedAt: Date;
  uploader: { fullName: string | null };
};

export type PortfolioStatsRecord = {
  portfolioStatus: PortfolioStatus;
  lead: { ticket: { toNumber(): number } | null; currentValue: { toNumber(): number } | null; contractDueDate: Date | null };
};

/** Venda e lead criados juntos (direto na carteira ou por importação). */
export interface CreatePortfolioEntryWrite {
  lead: Prisma.LeadUncheckedCreateInput;
  finalized: Omit<Prisma.LeadFinalizedUncheckedCreateInput, "leadId" | "duration"> & {
    /** Duração em dias calculada a partir da data de criação real do lead. */
    durationOf: (leadCreatedAt: Date) => number;
  };
  holder: Omit<Prisma.LeadFinalizedHolderUncheckedCreateInput, "leadFinalizedId"> | null;
  dependents: Omit<Prisma.LeadFinalizedDependentUncheckedCreateInput, "leadFinalizedId">[];
  portfolio: { teamId: string; source: PortfolioSource };
}

export type PortfolioHolderWrite =
  | { kind: "keep" }
  | { kind: "delete" }
  | {
      kind: "upsert";
      create: Prisma.LeadFinalizedHolderUncheckedCreateInput;
      update: Prisma.LeadFinalizedHolderUncheckedUpdateInput;
    };

export type PortfolioDependentWrite =
  | { kind: "update"; id: string; data: Prisma.LeadFinalizedDependentUncheckedUpdateInput }
  | { kind: "create"; data: Prisma.LeadFinalizedDependentUncheckedCreateInput };

/** Alterações do detalhe da venda, já decididas pelo serviço; o repositório só grava, na ordem dada. */
export interface PortfolioDetailWrite {
  leadId: string;
  leadPatch: Prisma.LeadUpdateInput | null;
  finalized: {
    id: string;
    patch: Prisma.LeadFinalizedUpdateInput | null;
    holder: PortfolioHolderWrite;
    dependentDeleteIds: string[];
    dependents: PortfolioDependentWrite[] | null;
  } | null;
}

export interface IPortfolioRepository {
  findTeamById(teamId: string): Promise<{ id: string; masterId: string } | null>;
  findTeamMember(teamId: string, profileId: string): Promise<{ id: string } | null>;
  leadCodeExists(leadCode: string): Promise<boolean>;

  /** Carteira com o mínimo para checar o acesso do closer. */
  findEntryAccess(leadId: string): Promise<{ id: string; teamId: string; lead: { closerId: string | null } } | null>;
  findEntryWithLead(leadId: string): Promise<PortfolioEntryRecord | null>;
  countEntries(where: Prisma.LeadPortfolioWhereInput): Promise<number>;
  findEntries(where: Prisma.LeadPortfolioWhereInput, page?: { skip: number; take: number }): Promise<PortfolioEntryRecord[]>;
  findStatsRows(where: Prisma.LeadPortfolioWhereInput): Promise<PortfolioStatsRecord[]>;
  findOperadoras(where: Prisma.LeadFinalizedWhereInput): Promise<Array<string | null>>;

  findLatestFinalizedWithDependentIds(leadId: string): Promise<{ id: string; dependents: { id: string }[] } | null>;
  findLatestFinalizedDetail(leadId: string): Promise<PortfolioFinalizedDetailRecord | null>;
  findAttachments(leadId: string): Promise<PortfolioAttachmentRecord[]>;
  findImportConflicts(teamId: string, conditions: Prisma.LeadWhereInput[]): Promise<Array<{ id: string; email: string | null; cnpj: string | null }>>;

  /** Lead, venda, titular, dependentes e carteira numa transação com o autor. Devolve o id do lead. */
  createEntry(write: CreatePortfolioEntryWrite, audit: LeadAuditContext): Promise<{ leadId: string }>;

  /** Atualiza a carteira e, se houver, o valor do lead (renovação), na mesma transação. */
  updateEntryAndLead(
    input: { leadId: string; portfolio: Prisma.LeadPortfolioUncheckedUpdateInput; lead: Prisma.LeadUncheckedUpdateInput | null },
    audit: LeadAuditContext,
  ): Promise<void>;

  /** Aplica o detalhe da venda numa transação com o autor. */
  applyDetailWrite(write: PortfolioDetailWrite, audit: LeadAuditContext): Promise<void>;
}
