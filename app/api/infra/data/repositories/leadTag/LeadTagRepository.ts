import { prisma } from "@/app/api/infra/data/prisma";
import { withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context";
import type { ILeadTagRepository } from "./ILeadTagRepository";

const tagSelect = {
  id: true,
  teamId: true,
  name: true,
  color: true,
  sortOrder: true,
  _count: { select: { assignments: true } },
  createdAt: true,
  updatedAt: true,
} as const;

const assignmentSelect = {
  id: true,
  leadId: true,
  tagId: true,
  createdAt: true,
} as const;

export class LeadTagRepository implements ILeadTagRepository {
  async listTeamTags(teamId: string) {
    return prisma.leadTag.findMany({
      where: { teamId },
      orderBy: { sortOrder: "asc" },
      select: tagSelect,
    });
  }

  async findTagById(tagId: string) {
    return prisma.leadTag.findUnique({
      where: { id: tagId },
      select: { id: true, teamId: true },
    });
  }

  async findTagInTeam(teamId: string, tagId: string) {
    return prisma.leadTag.findFirst({
      where: { id: tagId, teamId },
      select: { id: true },
    });
  }

  async findLastSortOrder(teamId: string) {
    const lastTag = await prisma.leadTag.findFirst({
      where: { teamId },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    return lastTag?.sortOrder ?? null;
  }

  async createTag(data: { teamId: string; name: string; color: string; sortOrder: number }) {
    return prisma.leadTag.create({ data, select: tagSelect });
  }

  async updateTag(tagId: string, data: { name: string; color: string }) {
    return prisma.leadTag.update({
      where: { id: tagId },
      data,
      select: tagSelect,
    });
  }

  /** Vínculos e tag saem na mesma transação: ou apaga os dois, ou nenhum. */
  async deleteTagWithAssignments(tagId: string, audit: LeadAuditContext): Promise<void> {
    await withLeadAuditContext(
      audit,
      async (tx) => {
        await tx.leadTagAssignment.deleteMany({ where: { tagId } });
        await tx.leadTag.delete({ where: { id: tagId } });
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
  }

  async findLeadById(leadId: string) {
    return prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, teamId: true },
    });
  }

  async listAssignmentsByLead(leadId: string) {
    return prisma.leadTagAssignment.findMany({
      where: { leadId },
      select: {
        ...assignmentSelect,
        tag: {
          select: {
            id: true,
            name: true,
            color: true,
            sortOrder: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  /** Erro P2002 (tag já aplicada) sai daqui e é tratado por quem chama, fora da transação. */
  async createAssignment(leadId: string, tagId: string, audit: LeadAuditContext) {
    return withLeadAuditContext(audit, (tx) =>
      tx.leadTagAssignment.create({ data: { leadId, tagId }, select: assignmentSelect }),
    );
  }

  async findAssignment(leadId: string, tagId: string) {
    return prisma.leadTagAssignment.findUnique({
      where: { leadId_tagId: { leadId, tagId } },
      select: assignmentSelect,
    });
  }

  async deleteAssignments(leadId: string, tagId: string, audit: LeadAuditContext): Promise<void> {
    await withLeadAuditContext(audit, (tx) => tx.leadTagAssignment.deleteMany({ where: { leadId, tagId } }));
  }
}

export const leadTagRepository = new LeadTagRepository();
