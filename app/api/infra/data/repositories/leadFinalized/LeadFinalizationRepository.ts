import { prisma } from "@/app/api/infra/data/prisma";
import { withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context";
import type {
  FinalizationLeadSnapshot,
  FinalizeContractRecord,
  FinalizeContractWrite,
  ILeadFinalizationRepository,
} from "./ILeadFinalizationRepository";

export class LeadFinalizationRepository implements ILeadFinalizationRepository {
  async findLeadForFinalization(leadId: string): Promise<FinalizationLeadSnapshot | null> {
    return prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, teamId: true, status: true, createdAt: true },
    });
  }

  /** Venda, titular, dependentes, lead, atividade e carteira: ou gravam todos, ou nenhum. */
  async finalizeContract(input: FinalizeContractWrite, audit: LeadAuditContext): Promise<FinalizeContractRecord> {
    return withLeadAuditContext(audit, async (tx) => {
      const leadFinalized = await tx.leadFinalized.create({
        data: {
          leadId: input.leadId,
          amount: input.amount,
          startDateAt: input.startDateAt,
          finalizedDateAt: input.finalizedDateAt,
          duration: input.duration,
          contractType: input.contractType,
          notes: input.notes,
          closerId: input.closerId,
          operadora: input.operadora,
          productName: input.productName,
          contractFileUrl: input.contractFileUrl,
          contractStoragePath: input.contractStoragePath,
        },
      });

      await tx.leadFinalizedHolder.create({
        data: {
          leadFinalizedId: leadFinalized.id,
          name: input.holder.name,
          razaoSocial: input.holder.razaoSocial,
          birthDate: input.holder.birthDate,
          document: input.holder.document,
          cnpj: input.holder.cnpj,
        },
      });

      if (input.dependents.length > 0) {
        await tx.leadFinalizedDependent.createMany({
          data: input.dependents.map((dependent) => ({
            leadFinalizedId: leadFinalized.id,
            ...dependent,
          })),
        });
      }

      const lead = await tx.lead.update({
        where: { id: input.leadId },
        data: { status: "contract_finalized", currentValue: input.amount },
      });

      await tx.leadActivity.create({
        data: {
          leadId: input.leadId,
          type: "status_change",
          body: input.activity.body,
          payload: input.activity.payload,
          createdBy: audit.actorProfileId,
        },
      });

      const portfolio = await tx.leadPortfolio.upsert({
        where: { leadId: input.leadId },
        create: {
          leadId: input.leadId,
          teamId: input.teamId,
          portfolioStatus: "active",
          source: input.portfolioSource,
        },
        update: {
          source: input.portfolioSource,
        },
        select: { id: true },
      });

      return { leadFinalized, lead, portfolioId: portfolio.id };
    });
  }
}

export const leadFinalizationRepository = new LeadFinalizationRepository();
