import type { Prisma } from "@prisma/client";
import { prisma } from "@/app/api/infra/data/prisma";
import { withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context";
import type {
  CreatePortfolioEntryWrite,
  IPortfolioRepository,
  PortfolioAttachmentRecord,
  PortfolioDetailWrite,
  PortfolioFinalizedDetailRecord,
  PortfolioStatsRecord,
} from "./IPortfolioRepository";
import { portfolioEntrySelect, type PortfolioEntryRecord } from "./portfolioSelects";

const finalizedDetailSelect = {
  id: true,
  operadora: true,
  productName: true,
  amount: true,
  startDateAt: true,
  finalizedDateAt: true,
  contractFileUrl: true,
  notes: true,
  contractType: true,
  holder: { select: { name: true, razaoSocial: true, birthDate: true, document: true, cnpj: true } },
  dependents: {
    select: { id: true, name: true, birthDate: true, parentesco: true, document: true },
    orderBy: { createdAt: "asc" as const },
  },
  closer: { select: { fullName: true, deletedAt: true, teamMemberships: { select: { teamId: true } } } },
} satisfies Prisma.LeadFinalizedSelect;

export class PortfolioRepository implements IPortfolioRepository {
  async findTeamById(teamId: string) {
    return prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true, masterId: true },
    });
  }

  async findTeamMember(teamId: string, profileId: string) {
    return prisma.teamMember.findFirst({
      where: { teamId, profileId },
      select: { id: true },
    });
  }

  async leadCodeExists(leadCode: string): Promise<boolean> {
    const existing = await prisma.lead.findUnique({ where: { leadCode }, select: { id: true } });
    return existing !== null;
  }

  async findEntryAccess(leadId: string) {
    return prisma.leadPortfolio.findUnique({
      where: { leadId },
      select: { id: true, teamId: true, lead: { select: { closerId: true } } },
    });
  }

  async findEntryWithLead(leadId: string): Promise<PortfolioEntryRecord | null> {
    return prisma.leadPortfolio.findUnique({
      where: { leadId },
      select: portfolioEntrySelect,
    });
  }

  async countEntries(where: Prisma.LeadPortfolioWhereInput): Promise<number> {
    return prisma.leadPortfolio.count({ where });
  }

  async findEntries(where: Prisma.LeadPortfolioWhereInput, page?: { skip: number; take: number }): Promise<PortfolioEntryRecord[]> {
    return prisma.leadPortfolio.findMany({
      where,
      select: portfolioEntrySelect,
      orderBy: { updatedAt: "desc" },
      ...(page ? { skip: page.skip, take: page.take } : {}),
    });
  }

  async findStatsRows(where: Prisma.LeadPortfolioWhereInput): Promise<PortfolioStatsRecord[]> {
    return prisma.leadPortfolio.findMany({
      where,
      select: {
        portfolioStatus: true,
        lead: { select: { ticket: true, currentValue: true, contractDueDate: true } },
      },
    });
  }

  async findOperadoras(where: Prisma.LeadFinalizedWhereInput): Promise<Array<string | null>> {
    const rows = await prisma.leadFinalized.findMany({
      where,
      select: { operadora: true },
      distinct: ["operadora"],
      orderBy: { operadora: "asc" },
    });
    return rows.map((row) => row.operadora);
  }

  async findLatestFinalizedWithDependentIds(leadId: string) {
    return prisma.leadFinalized.findFirst({
      where: { leadId },
      select: { id: true, dependents: { select: { id: true } } },
      orderBy: { createdAt: "desc" },
    });
  }

  async findLatestFinalizedDetail(leadId: string): Promise<PortfolioFinalizedDetailRecord | null> {
    return prisma.leadFinalized.findFirst({
      where: { leadId },
      select: finalizedDetailSelect,
      orderBy: { createdAt: "desc" },
    });
  }

  async findAttachments(leadId: string): Promise<PortfolioAttachmentRecord[]> {
    return prisma.leadAttachment.findMany({
      where: { leadId },
      select: {
        id: true,
        fileName: true,
        fileUrl: true,
        fileType: true,
        fileSize: true,
        uploadedAt: true,
        uploader: { select: { fullName: true } },
      },
      orderBy: { uploadedAt: "desc" },
    });
  }

  async findImportConflicts(teamId: string, conditions: Prisma.LeadWhereInput[]) {
    return prisma.lead.findMany({
      where: { teamId, OR: conditions },
      select: { id: true, email: true, cnpj: true },
    });
  }

  /** Lead, venda, titular, dependentes e carteira: ou gravam todos, ou nenhum. */
  async createEntry(write: CreatePortfolioEntryWrite, audit: LeadAuditContext): Promise<{ leadId: string }> {
    return withLeadAuditContext(audit, async (tx) => {
      const lead = await tx.lead.create({ data: write.lead });

      const { durationOf, ...finalizedData } = write.finalized;
      const finalized = await tx.leadFinalized.create({
        data: {
          ...finalizedData,
          leadId: lead.id,
          duration: durationOf(lead.createdAt),
        },
      });

      if (write.holder) {
        await tx.leadFinalizedHolder.create({
          data: { ...write.holder, leadFinalizedId: finalized.id },
        });
      }

      if (write.dependents.length > 0) {
        await tx.leadFinalizedDependent.createMany({
          data: write.dependents.map((dependent) => ({ ...dependent, leadFinalizedId: finalized.id })),
        });
      }

      await tx.leadPortfolio.create({
        data: {
          leadId: lead.id,
          teamId: write.portfolio.teamId,
          portfolioStatus: "active",
          source: write.portfolio.source,
        },
      });

      return { leadId: lead.id };
    });
  }

  async updateEntryAndLead(
    input: { leadId: string; portfolio: Prisma.LeadPortfolioUncheckedUpdateInput; lead: Prisma.LeadUncheckedUpdateInput | null },
    audit: LeadAuditContext,
  ): Promise<void> {
    await withLeadAuditContext(audit, async (tx) => {
      await tx.leadPortfolio.update({ where: { leadId: input.leadId }, data: input.portfolio });
      if (input.lead) {
        await tx.lead.update({ where: { id: input.leadId }, data: input.lead });
      }
    });
  }

  /** Ordem preservada: lead, venda, titular, dependentes (apagar, depois atualizar/criar). */
  async applyDetailWrite(write: PortfolioDetailWrite, audit: LeadAuditContext): Promise<void> {
    await withLeadAuditContext(audit, async (tx) => {
      if (write.leadPatch) {
        await tx.lead.update({ where: { id: write.leadId }, data: write.leadPatch });
      }

      const finalized = write.finalized;
      if (!finalized) return;

      if (finalized.patch) {
        await tx.leadFinalized.update({ where: { id: finalized.id }, data: finalized.patch });
      }

      if (finalized.holder.kind === "delete") {
        await tx.leadFinalizedHolder.deleteMany({ where: { leadFinalizedId: finalized.id } });
      } else if (finalized.holder.kind === "upsert") {
        await tx.leadFinalizedHolder.upsert({
          where: { leadFinalizedId: finalized.id },
          create: finalized.holder.create,
          update: finalized.holder.update,
        });
      }

      if (finalized.dependents) {
        if (finalized.dependentDeleteIds.length > 0) {
          await tx.leadFinalizedDependent.deleteMany({ where: { id: { in: finalized.dependentDeleteIds } } });
        }
        for (const dependent of finalized.dependents) {
          if (dependent.kind === "update") {
            await tx.leadFinalizedDependent.update({ where: { id: dependent.id }, data: dependent.data });
          } else {
            await tx.leadFinalizedDependent.create({ data: dependent.data });
          }
        }
      }
    });
  }
}

export const portfolioRepository = new PortfolioRepository();
