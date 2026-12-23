import { LeadFinalized } from "@prisma/client";
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context";

export interface CreateLeadFinalizedDTO {
  leadId: string;
  finalizedAt: Date;
  startDateAt: Date;
  duration: number;
  amount: number;
  notes?: string;
}

export interface ILeadFinalizedRepository {
  /**
   * Cria um registro de venda finalizada
   */
  create(data: CreateLeadFinalizedDTO, audit: LeadAuditContext): Promise<LeadFinalized>;

  /**
   * Busca registros de vendas finalizadas por leadId
   */
  findByLeadId(leadId: string): Promise<LeadFinalized[]>;

  /**
   * Busca o último registro de venda finalizada de um lead
   */
  findLatestByLeadId(leadId: string): Promise<LeadFinalized | null>;
}
