import { ActivityType } from "@prisma/client";
import { prisma } from "@/app/api/infra/data/prisma";
import { withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context";

export interface AssignableTeamMember {
  profileId: string;
  role: string;
}

export interface ILeadAutomationRepository {
  listAssignableMembers(teamId: string): Promise<AssignableTeamMember[]>;
  assignOperator(leadId: string, profileId: string, audit: LeadAuditContext): Promise<void>;
  createAutomationAssignActivity(input: { leadId: string; ruleId: string; ruleName: string; assignedTo: string }): Promise<void>;
}

export class LeadAutomationRepository implements ILeadAutomationRepository {
  async listAssignableMembers(teamId: string): Promise<AssignableTeamMember[]> {
    return prisma.teamMember.findMany({
      where: { teamId },
      select: { profileId: true, role: true },
      orderBy: { createdAt: "asc" },
    });
  }

  /** Automação não tem usuário autenticado: quem chama passa `actorProfileId: null` e `source: "automation"`. */
  async assignOperator(leadId: string, profileId: string, audit: LeadAuditContext): Promise<void> {
    await withLeadAuditContext(audit, (tx) =>
      tx.lead.update({
        where: { id: leadId },
        data: { assignedTo: profileId },
      }),
    );
  }

  async createAutomationAssignActivity(input: { leadId: string; ruleId: string; ruleName: string; assignedTo: string }): Promise<void> {
    await prisma.leadActivity.create({
      data: {
        leadId: input.leadId,
        type: ActivityType.note,
        body: `Atribuição automática via regra "${input.ruleName}"`,
        payload: {
          kind: "automation_assign",
          ruleId: input.ruleId,
          assignedTo: input.assignedTo,
        },
      },
    });
  }
}

export const leadAutomationRepository = new LeadAutomationRepository();
