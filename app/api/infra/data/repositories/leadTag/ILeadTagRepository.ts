import type { LeadAuditContext } from "@/lib/leads/lead-audit-context";

export interface LeadTagRecord {
  id: string;
  teamId: string;
  name: string;
  color: string;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  _count: { assignments: number };
}

export interface LeadTagAssignmentRecord {
  id: string;
  leadId: string;
  tagId: string;
  createdAt: Date;
}

export interface ILeadTagRepository {
  listTeamTags(teamId: string): Promise<LeadTagRecord[]>;
  findTagById(tagId: string): Promise<{ id: string; teamId: string } | null>;
  findTagInTeam(teamId: string, tagId: string): Promise<{ id: string } | null>;
  findLastSortOrder(teamId: string): Promise<number | null>;
  createTag(data: { teamId: string; name: string; color: string; sortOrder: number }): Promise<LeadTagRecord>;
  updateTag(tagId: string, data: { name: string; color: string }): Promise<LeadTagRecord>;
  deleteTagWithAssignments(tagId: string, audit: LeadAuditContext): Promise<void>;
  findLeadById(leadId: string): Promise<{ id: string; teamId: string | null } | null>;
  listAssignmentsByLead(leadId: string): Promise<Array<LeadTagAssignmentRecord & { tag: { id: string; name: string; color: string; sortOrder: number } }>>;
  createAssignment(leadId: string, tagId: string, audit: LeadAuditContext): Promise<LeadTagAssignmentRecord>;
  findAssignment(leadId: string, tagId: string): Promise<LeadTagAssignmentRecord | null>;
  deleteAssignments(leadId: string, tagId: string, audit: LeadAuditContext): Promise<void>;
}
