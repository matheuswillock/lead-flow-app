import type { Prisma } from "@prisma/client";
import { prisma } from "@/app/api/infra/data/prisma";
import type { InstallmentPlanItem } from "@/lib/commissions/commissionSchedule";
import {
  DuplicateCommissionSaleError,
  type CommissionEntryRecord,
  type CommissionTeamMember,
  type CommissionWriteData,
  type ICommissionRepository,
  type UncommissionedSale,
} from "./ICommissionRepository";

export const UNCOMMISSIONED_SALES_LIMIT = 200;

const personSelect ={ select: { id: true, fullName: true, email: true } } as const;

const entrySelect = {
  id: true,
  leadFinalizedId: true,
  clientName: true,
  operadora: true,
  origin: true,
  production: true,
  saleAmount: true,
  commissionPercent: true,
  startDate: true,
  isAdvanced: true,
  advanceFeePercent: true,
  notes: true,
  createdAt: true,
  sdr: personSelect,
  closer: personSelect,
  installments: {
    select: {
      id: true,
      number: true,
      percent: true,
      amount: true,
      dueMonth: true,
      status: true,
      receivedAt: true,
    },
    orderBy: { number: "asc" },
  },
} satisfies Prisma.CommissionEntrySelect;

type EntryRow = Prisma.CommissionEntryGetPayload<{ select: typeof entrySelect }>;

const uncommissionedSaleSelect = {
  id: true,
  amount: true,
  startDateAt: true,
  operadora: true,
  closerId: true,
  holder: { select: { name: true, razaoSocial: true } },
  lead: { select: { name: true, razaoSocial: true, assignedTo: true, closerId: true } },
} satisfies Prisma.LeadFinalizedSelect;

type UncommissionedSaleRow = Prisma.LeadFinalizedGetPayload<{ select: typeof uncommissionedSaleSelect }>;

/** Vigência gravada ao meio-dia UTC para o dia não mudar em nenhum fuso do Brasil. */
export function startDateToStorage(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00.000Z`);
}

export function dueMonthToStorage(monthKey: string): Date {
  return new Date(`${monthKey}-01T00:00:00.000Z`);
}

function personName(person: { fullName: string | null; email: string }): string {
  return person.fullName?.trim() || person.email;
}

function toEntryRecord(row: EntryRow): CommissionEntryRecord {
  return {
    id: row.id,
    leadFinalizedId: row.leadFinalizedId,
    clientName: row.clientName,
    operadora: row.operadora,
    sdr: row.sdr ? { id: row.sdr.id, name: personName(row.sdr) } : null,
    closer: row.closer ? { id: row.closer.id, name: personName(row.closer) } : null,
    origin: row.origin,
    production: row.production,
    saleAmount: Number(row.saleAmount),
    commissionPercent: Number(row.commissionPercent),
    startDate: row.startDate.toISOString().slice(0, 10),
    isAdvanced: row.isAdvanced,
    advanceFeePercent: row.advanceFeePercent === null ? null : Number(row.advanceFeePercent),
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    installments: row.installments.map((installment) => ({
      id: installment.id,
      number: installment.number,
      percent: Number(installment.percent),
      amount: Number(installment.amount),
      dueMonthKey: installment.dueMonth.toISOString().slice(0, 7),
      status: installment.status,
      receivedAt: installment.receivedAt?.toISOString() ?? null,
    })),
  };
}

function toUncommissionedSale(row: UncommissionedSaleRow): UncommissionedSale {
  const clientName =
    row.holder?.razaoSocial?.trim() ||
    row.lead.razaoSocial?.trim() ||
    row.holder?.name?.trim() ||
    row.lead.name;
  return {
    leadFinalizedId: row.id,
    clientName,
    operadora: row.operadora,
    saleAmount: Number(row.amount),
    startDate: row.startDateAt.toISOString().slice(0, 10),
    sdrId: row.lead.assignedTo,
    closerId: row.closerId ?? row.lead.closerId,
  };
}

function toWriteColumns(data: CommissionWriteData) {
  return {
    clientName: data.clientName,
    operadora: data.operadora,
    sdrId: data.sdrId,
    closerId: data.closerId,
    origin: data.origin,
    production: data.production,
    saleAmount: data.saleAmount,
    commissionPercent: data.commissionPercent,
    startDate: startDateToStorage(data.startDate),
    isAdvanced: data.isAdvanced,
    advanceFeePercent: data.isAdvanced ? data.advanceFeePercent : null,
    notes: data.notes,
  };
}

function toInstallmentColumns(item: InstallmentPlanItem, receivedAt: Date | null) {
  return {
    number: item.number,
    percent: item.percent,
    amount: item.amount,
    dueMonth: dueMonthToStorage(item.dueMonthKey),
    status: receivedAt ? ("received" as const) : ("pending" as const),
    receivedAt,
  };
}

function uncommissionedSaleWhere(teamId: string): Prisma.LeadFinalizedWhereInput {
  return { commissionEntry: null, lead: { teamId, deletedAt: null } };
}

export class CommissionRepository implements ICommissionRepository {
  async listByTeamAndYear(teamId: string, year: number): Promise<CommissionEntryRecord[]> {
    const rows = await prisma.commissionEntry.findMany({
      where: {
        teamId,
        startDate: {
          gte: new Date(Date.UTC(year, 0, 1)),
          lt: new Date(Date.UTC(year + 1, 0, 1)),
        },
      },
      select: entrySelect,
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    });
    return rows.map(toEntryRecord);
  }

  async findById(teamId: string, entryId: string): Promise<CommissionEntryRecord | null> {
    const row = await prisma.commissionEntry.findFirst({
      where: { id: entryId, teamId },
      select: entrySelect,
    });
    return row ? toEntryRecord(row) : null;
  }

  async create(input: {
    teamId: string;
    profileId: string;
    leadFinalizedId: string | null;
    data: CommissionWriteData;
    plan: InstallmentPlanItem[];
  }): Promise<CommissionEntryRecord> {
    const receivedAt = input.data.isAdvanced ? new Date() : null;
    try {
      const row = await prisma.commissionEntry.create({
        data: {
          ...toWriteColumns(input.data),
          teamId: input.teamId,
          leadFinalizedId: input.leadFinalizedId,
          createdBy: input.profileId,
          updatedBy: input.profileId,
          installments: {
            create: input.plan.map((item) => toInstallmentColumns(item, receivedAt)),
          },
        },
        select: entrySelect,
      });
      return toEntryRecord(row);
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        throw new DuplicateCommissionSaleError();
      }
      throw error;
    }
  }

  async update(input: {
    teamId: string;
    entryId: string;
    profileId: string;
    data: CommissionWriteData;
    plan: InstallmentPlanItem[];
  }): Promise<CommissionEntryRecord | null> {
    return prisma.$transaction(async (tx) => {
      const current = await tx.commissionEntry.findFirst({
        where: { id: input.entryId, teamId: input.teamId },
        select: { id: true, isAdvanced: true, installments: { select: { number: true, receivedAt: true } } },
      });
      if (!current) return null;

      // Ao desfazer a antecipação, o recebimento em bloco também é desfeito.
      const keepsReceipts = !(current.isAdvanced && !input.data.isAdvanced);
      const receivedByNumber = new Map(
        keepsReceipts
          ? current.installments.map((installment) => [installment.number, installment.receivedAt])
          : [],
      );
      const advancedAt = input.data.isAdvanced ? new Date() : null;

      await tx.commissionInstallment.deleteMany({ where: { entryId: current.id } });
      const row = await tx.commissionEntry.update({
        where: { id: current.id },
        data: {
          ...toWriteColumns(input.data),
          updatedBy: input.profileId,
          installments: {
            create: input.plan.map((item) =>
              toInstallmentColumns(item, receivedByNumber.get(item.number) ?? advancedAt),
            ),
          },
        },
        select: entrySelect,
      });
      return toEntryRecord(row);
    });
  }

  async delete(teamId: string, entryId: string): Promise<boolean> {
    const result = await prisma.commissionEntry.deleteMany({ where: { id: entryId, teamId } });
    return result.count > 0;
  }

  async setInstallmentReceived(input: {
    teamId: string;
    entryId: string;
    number: number;
    receivedAt: Date | null;
  }): Promise<CommissionEntryRecord | null> {
    const result = await prisma.commissionInstallment.updateMany({
      where: { entryId: input.entryId, number: input.number, entry: { teamId: input.teamId } },
      data: {
        status: input.receivedAt ? "received" : "pending",
        receivedAt: input.receivedAt,
      },
    });
    if (result.count === 0) return null;
    return this.findById(input.teamId, input.entryId);
  }

  async listTeamMembers(teamId: string): Promise<CommissionTeamMember[]> {
    const members = await prisma.teamMember.findMany({
      where: { teamId, profile: { deletedAt: null } },
      select: { functions: true, profile: { select: { id: true, fullName: true, email: true } } },
    });
    return members
      .map((member) => ({
        id: member.profile.id,
        name: personName(member.profile),
        isSdr: member.functions.includes("SDR"),
        isCloser: member.functions.includes("CLOSER"),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }

  async listUncommissionedSales(teamId: string): Promise<{ sales: UncommissionedSale[]; total: number }> {
    const where = uncommissionedSaleWhere(teamId);
    const [rows, total] = await Promise.all([
      prisma.leadFinalized.findMany({
        where,
        select: uncommissionedSaleSelect,
        orderBy: { startDateAt: "desc" },
        take: UNCOMMISSIONED_SALES_LIMIT,
      }),
      prisma.leadFinalized.count({ where }),
    ]);
    return { sales: rows.map(toUncommissionedSale), total };
  }

  async findUncommissionedSale(teamId: string, leadFinalizedId: string): Promise<UncommissionedSale | null> {
    const row = await prisma.leadFinalized.findFirst({
      where: { ...uncommissionedSaleWhere(teamId), id: leadFinalizedId },
      select: uncommissionedSaleSelect,
    });
    return row ? toUncommissionedSale(row) : null;
  }
}

export const commissionRepository = new CommissionRepository();
