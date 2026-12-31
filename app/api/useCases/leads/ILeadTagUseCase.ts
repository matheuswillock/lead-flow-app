import { Output } from "@/lib/output";
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context";

export interface ILeadTagUseCase {
  listTeamTags(teamId: string): Promise<Output>;
  createTeamTag(teamId: string, profileId: string, name: string, color: string): Promise<Output>;
  updateTeamTag(teamId: string, tagId: string, name: string, color: string): Promise<Output>;
  deleteTeamTag(teamId: string, tagId: string, audit: LeadAuditContext): Promise<Output>;
  listLeadTags(leadId: string, teamId: string): Promise<Output>;
  applyTagToLead(leadId: string, tagId: string, teamId: string, audit: LeadAuditContext): Promise<Output>;
  removeTagFromLead(leadId: string, tagId: string, teamId: string, audit: LeadAuditContext): Promise<Output>;
}
