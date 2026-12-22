import { Lead, LeadStatus, Prisma } from "@prisma/client";
import type { LeadCloserForCalendar, LeadForAttendeesRoleMap } from "@/app/api/v1/leads/[id]/schedule/attendees/ScheduleAttendeesTypes";
import type { CustomFieldFilterInput, CustomFieldSortInput } from "@/lib/leadCustomFields/customFieldQuery";
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context";

export type LeadRecord = Lead & {
  razaoSocial: string | null;
};

export type LeadCreateRepositoryInput = Prisma.LeadCreateInput & {
  razaoSocial?: string | null;
};

export type LeadUpdateRepositoryInput = Prisma.LeadUpdateInput & {
  razaoSocial?: string | null;
};

export type TransferToTeamSanitization = {
  leadId: string;
  clearEmail: boolean;
  clearCnpj: boolean;
};

/**
 * Campos escalares que as rotas de lead precisam para decidir autorizacao e
 * regras de reuniao, sem carregar o registro completo com relacoes.
 */
export type LeadAuthorizationSnapshot = Pick<
  Lead,
  "id" | "teamId" | "status" | "closerId" | "assignedTo" | "isTransfer" | "meetingDate"
>;

export type LeadScheduleContext = Pick<
  Lead,
  | "id"
  | "teamId"
  | "name"
  | "email"
  | "status"
  | "managerId"
  | "assignedTo"
  | "closerId"
  | "meetingLink"
  | "leadCode"
  | "meetingType"
  | "isTransfer"
> & { assignee: { email: string } | null };


/** Identificacao minima usada em mensagens de conflito de lead. */
export type LeadConflictRef = Pick<Lead, "id" | "leadCode" | "name">;

/**
 * Lead duplicado detectado na ingestao do Meta. Carrega `teamId` porque o
 * webhook precisa dele para invalidar o cache do time.
 */
export type LeadDuplicateByEmail = Pick<Lead, "id" | "teamId" | "leadCode" | "name" | "email">;

/** Conflitos de email/CNPJ no time destino de uma transferencia. */
export type LeadTransferConflict = Pick<
  Lead,
  "id" | "email" | "cnpj" | "leadCode" | "name" | "status"
>;

export interface ILeadRepository {
  /** Toda escrita recebe o autor e a origem explícitos (`audit`), nunca presumidos. */
  create(data: LeadCreateRepositoryInput, audit: LeadAuditContext): Promise<LeadRecord>;
  findById(id: string): Promise<LeadRecord | null>;
  findAuthorizationSnapshotById(id: string): Promise<LeadAuthorizationSnapshot | null>;
  findScheduleContextById(id: string): Promise<LeadScheduleContext | null>;
  /** Lead do mesmo time com o CNPJ informado, ignorando opcionalmente um id. */
  findCnpjConflictInTeam(input: { teamId: string; cnpj: string; excludeLeadId?: string }): Promise<LeadConflictRef | null>;
  /**
   * SPEC 40 R40-17: lead do mesmo TIME com o e-mail informado — mesmo escopo
   * do índice único `@@unique([teamId, email])` que gera a corrida em
   * `LeadUseCase.createLeadInternal`. `findDuplicateByManagerAndEmail`
   * filtra por `managerId` (dono da conta, que pode ter vários times) e por
   * isso podia devolver o lead de OUTRO time do mesmo master — a atividade
   * de duplicata caía no CRM errado.
   */
  findEmailConflictInTeam(input: { teamId: string; email: string; excludeLeadId?: string }): Promise<LeadConflictRef | null>;
  /** Leads do time destino que conflitam com o lead transferido. */
  findTransferConflictsInTeam(input: { targetTeamId: string; excludeLeadId: string; filters: Prisma.LeadWhereInput[] }): Promise<LeadTransferConflict[]>;
  /** Desmarca o estado de transferencia pendente do lead. */
  clearTransferFlag(id: string, audit: LeadAuditContext): Promise<LeadRecord>;
  /**
   * Lead ja existente na conta com o mesmo e-mail. Usado pela ingestao do Meta
   * Lead Ads para nao duplicar contato entrando pelo mesmo formulario.
   */
  findDuplicateByManagerAndEmail(
    managerId: string,
    email: string
  ): Promise<LeadDuplicateByEmail | null>;
  findByLeadCode(leadCode: string): Promise<Lead | null>;
  findLeadByPhoneInTeam(teamId: string, normalizedPhone: string): Promise<Pick<Lead, "id"> | null>;
  /**
   * Localiza ou cria um lead para o telefone dentro de uma transação com
   * advisory lock por (teamId, normalizedPhone), evitando que mensagens
   * inbound concorrentes do WhatsApp criem leads duplicados para o mesmo
   * contato antes que a primeira criação seja visível para a segunda.
   */
  findOrCreateLeadByPhoneInTeam(params: {
    teamId: string;
    normalizedPhone: string;
    leadCode: string;
    displayName: string;
    masterId: string;
    conversationId: string;
    audit: LeadAuditContext;
  }): Promise<{ id: string; created: boolean }>;
  findByManagerId(
    managerId: string, 
    options?: {
      status?: LeadStatus;
      assignedTo?: string;
      page?: number;
      limit?: number;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
    }
  ): Promise<{ leads: Lead[]; total: number }>;
  findAllByManagerId(
    managerId: string, 
    options?: {
      status?: LeadStatus;
      assignedTo?: string;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
    }
  ): Promise<{ leads: Lead[] }>;
  findAllByTeamId(
    teamId: string,
    options?: {
      status?: LeadStatus;
      assignedTo?: string;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
      calendarWindowStart?: Date;
      calendarWindowEnd?: Date;
      customFieldFilters?: CustomFieldFilterInput[];
      customFieldSort?: CustomFieldSortInput;
      limit?: number;
    }
  ): Promise<{ leads: Lead[]; total: number }>;
  findAllByOperatorId(
    operatorId: string, 
    options?: {
      status?: LeadStatus;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
    }
  ): Promise<{ leads: Lead[] }>;
  findAllByOperatorIdInTeam(
    operatorId: string,
    teamId: string,
    options?: {
      status?: LeadStatus;
      assignedTo?: string;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
      calendarWindowStart?: Date;
      calendarWindowEnd?: Date;
      customFieldFilters?: CustomFieldFilterInput[];
      customFieldSort?: CustomFieldSortInput;
      limit?: number;
    }
  ): Promise<{ leads: Lead[]; total: number }>;
  update(id: string, data: LeadUpdateRepositoryInput, audit: LeadAuditContext): Promise<LeadRecord>;
  updateStatus(id: string, status: LeadStatus, audit: LeadAuditContext, extraData?: Prisma.LeadUpdateInput): Promise<Lead>;
  assignToOperator(id: string, operatorId: string, audit: LeadAuditContext): Promise<Lead>;
  transferToManager(id: string, newManagerId: string, audit: LeadAuditContext, reason?: string): Promise<Lead>;
  transferToTeam(
    id: string,
    targetTeamId: string,
    closerId: string,
    sdrId: string | null,
    audit: LeadAuditContext,
    sanitizations?: TransferToTeamSanitization[],
    options?: { targetManagerId?: string }
  ): Promise<Lead>;
  getLeadsByStatus(managerId: string, status: LeadStatus): Promise<Lead[]>;
  reassignLeadsToMaster(deletedUserId: string, masterId: string, audit: LeadAuditContext): Promise<number>;
  /** Busca apenas os dados do closer com tokens OAuth — usado pelo calendário para RSVP do Google */
  findCloserForCalendar(leadId: string): Promise<LeadCloserForCalendar | null>;
  /** Busca os dados mínimos necessários para montar o roleMap de participantes */
  findForAttendeesRoleMap(leadId: string): Promise<LeadForAttendeesRoleMap | null>;
  /** Busca leads do time com email ou CNPJ em conflito — usado pela importação para dedupe */
  findImportConflicts(
    teamId: string,
    emails: string[],
    cnpjs: string[]
  ): Promise<Array<{ id: string; email: string | null; cnpj: string | null; status: LeadStatus | null }>>;
  findDuplicateDirectMatches(
    teamId: string,
    input: { phone?: string; email?: string; excludeLeadId?: string; limit?: number }
  ): Promise<LeadDuplicateCandidateRecord[]>;
  findDuplicateScanCandidates(
    teamId: string,
    input: { hasPhone: boolean; hasEmail: boolean; excludeLeadId?: string; limit?: number }
  ): Promise<LeadDuplicateCandidateRecord[]>;
  getMergeRelationSnapshot(
    targetLeadId: string,
    sourceLeadId: string
  ): Promise<LeadMergeRelationSnapshot>;
  mergeLeadsInTransaction(input: LeadMergeTransactionInput): Promise<void>;
}

export type LeadDuplicateCandidateRecord = {
  id: string;
  leadCode: string;
  name: string;
  phone: string | null;
  email: string | null;
  status: LeadStatus | null;
  createdAt: Date;
};

export type LeadMergeRecord = Pick<
  Lead,
  | "id"
  | "leadCode"
  | "teamId"
  | "isTransfer"
  | "email"
  | "phone"
  | "cnpj"
  | "razaoSocial"
  | "age"
  | "currentHealthPlan"
  | "currentValue"
  | "referenceHospital"
  | "currentTreatment"
  | "notes"
  | "soldPlan"
  | "ticket"
  | "contractDueDate"
  | "referrerName"
  | "referrerPhone"
  | "meetingTitle"
  | "meetingNotes"
  | "meetingLink"
  | "meetingType"
>;

export type LeadMergeRelationSnapshot = {
  targetPortfolio: boolean;
  sourcePortfolio: boolean;
  targetProposalReview: boolean;
  sourceProposalReview: boolean;
  targetSchedule: boolean;
  sourceSchedule: boolean;
};

export type LeadMergeTransactionInput = {
  targetLead: LeadMergeRecord;
  sourceLead: LeadMergeRecord;
  fillPatch: Prisma.LeadUpdateInput;
  mergedByProfileId: string;
  migratePortfolio: boolean;
  migrateProposalReview: boolean;
};
