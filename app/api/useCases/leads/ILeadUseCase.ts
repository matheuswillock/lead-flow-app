import type { TeamAccess } from "@/app/api/v1/utils/teamAccess";
import { LeadStatus, MeetingHeald, Prisma } from "@prisma/client";
import { Output } from "@/lib/output";
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context";
import { CreateLeadRequest } from "../../v1/leads/DTO/requestToCreateLead";
import { UpdateLeadRequest } from "../../v1/leads/DTO/requestToUpdateLead";
import { TransferLeadRequest } from "../../v1/leads/DTO/requestToTransferLead";
import { TransferLeadBetweenTeamsRequest } from "../../v1/leads/DTO/requestToTransferLeadBetweenTeams";
import type { TransferLeadBetweenTeamsResult } from "../../v1/leads/DTO/transferLeadBetweenTeamsResult";
import type { LeadWriteOrigin } from "./LeadWriteOrigin";

export interface LeadCreationActivityContext {
  body?: string;
  payload?: Prisma.InputJsonValue | null;
  authorAsStudio?: boolean;
}

export interface LeadCreateOptions {
  autoScheduleMeeting?: boolean;
  /** Origem da escrita. Sem ela, o autor é o perfil autenticado e a origem é `app`. */
  origin?: LeadWriteOrigin;
}

export interface UpdateLeadStatusTriggerInput {
  followUpAt?: string;
  followUpNotes?: string;
  reason?: string;
  reasonDetails?: string;
  confirmRuleId?: string;
  meetingHeald?: MeetingHeald | null;
}

export type LeadStatusTransitionMode = "validate" | "apply";

/** Quem pediu a exclusão: a tela (app) ou o agente via MCP. O time e o motivo vão para a auditoria. */
export type LeadDeleteOptions = {
  source: "app" | "mcp";
  teamId: string;
  reason?: string | null;
};

/** Resultado do Output quando a exclusão está pausada pela trava de série. */
export type LeadDeletionPausedResult = {
  status: "paused";
  pausedUntil: Date;
  retryAfterSeconds: number;
};

export function isLeadDeletionPaused(result: unknown): result is LeadDeletionPausedResult {
  return typeof result === "object" && result !== null && (result as { status?: unknown }).status === "paused";
}

export interface ILeadUseCase {
  createLead(
    supabaseId: string,
    data: CreateLeadRequest,
    teamId?: string,
    creationActivityContext?: LeadCreationActivityContext,
    options?: LeadCreateOptions
  ): Promise<Output>;
  createLeadFromImport(supabaseId: string, data: CreateLeadRequest, teamId?: string): Promise<Output>;
  getLeadById(supabaseId: string, id: string, resolvedProfileId?: string): Promise<Output>;
  getLeadsByManager(
    supabaseId: string,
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
  ): Promise<Output>;
  getAllLeadsByUserRoleWithCtx(
    access: TeamAccess,
    options?: {
      status?: LeadStatus;
      assignedTo?: string;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
      calendarWindowStart?: Date;
      calendarWindowEnd?: Date;
    }
  ): Promise<Output>;
  getAllLeadsByUserRole(
    supabaseId: string,
    options?: {
      status?: LeadStatus;
      assignedTo?: string;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
      role: string;
      teamId?: string;
    }
  ): Promise<Output>;
  updateLead(supabaseId: string, id: string, data: UpdateLeadRequest, origin?: LeadWriteOrigin): Promise<Output>;
  deleteLead(supabaseId: string, id: string, options: LeadDeleteOptions): Promise<Output>;
  updateLeadStatus(
    supabaseId: string,
    id: string,
    status: LeadStatus,
    trigger?: UpdateLeadStatusTriggerInput,
    mode?: LeadStatusTransitionMode,
    origin?: LeadWriteOrigin
  ): Promise<Output>;
  assignLeadToOperator(supabaseId: string, id: string, operatorId: string, origin?: LeadWriteOrigin): Promise<Output>;
  transferLead(supabaseId: string, id: string, data: TransferLeadRequest, origin?: LeadWriteOrigin): Promise<Output>;
  transferLeadBetweenTeams(
    supabaseId: string,
    callerTeamId: string,
    id: string,
    data: TransferLeadBetweenTeamsRequest,
    origin?: LeadWriteOrigin
  ): Promise<Output>;
  runDeferredTransferScheduleAfterTransfer(leadId: string, transferResult: TransferLeadBetweenTeamsResult, audit: LeadAuditContext): Promise<void>;
  getLeadsByStatus(supabaseId: string, status: LeadStatus): Promise<Output>;
}
