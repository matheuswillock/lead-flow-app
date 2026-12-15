import { Output } from "@/lib/output";
import {
  buildInstallmentPlan,
  buildMonthlySummary,
  currentMonthKeyIn,
  monthKeyFromIsoDate,
  resolveInstallmentState,
  summarizeCommission,
} from "@/lib/commissions/commissionSchedule";
import {
  DuplicateCommissionSaleError,
  type CommissionEntryRecord,
  type CommissionWriteData,
  type ICommissionRepository,
} from "@/app/api/infra/data/repositories/commission/ICommissionRepository";
import { commissionRepository } from "@/app/api/infra/data/repositories/commission/CommissionRepository";
import type {
  CommissionCreateInput,
  CommissionErrorCode,
  CommissionScope,
  ICommissionUseCase,
} from "./ICommissionUseCase";

function failure(message: string, errorCode: CommissionErrorCode): Output {
  return new Output(false, [], [message], { errorCode });
}

function unexpected(context: string, error: unknown): Output {
  console.error(`[CommissionUseCase][${context}] Error:`, error);
  return new Output(false, [], ["Não foi possível concluir. Tente de novo."], null);
}

export function presentCommissionEntry(entry: CommissionEntryRecord, currentMonthKey: string) {
  const summary = summarizeCommission(entry, currentMonthKey);
  return {
    ...entry,
    summary,
    installments: entry.installments.map((installment) => ({
      ...installment,
      state: resolveInstallmentState(installment, currentMonthKey, entry.isAdvanced),
    })),
  };
}

export class CommissionUseCase implements ICommissionUseCase {
  constructor(private readonly repository: ICommissionRepository) {}

  async getOverview(scope: CommissionScope, year: number): Promise<Output> {
    try {
      const currentMonthKey = currentMonthKeyIn(scope.timeZone);
      const [entries, members, backlog] = await Promise.all([
        this.repository.listByTeamAndYear(scope.teamId, year),
        this.repository.listTeamMembers(scope.teamId),
        this.repository.listUncommissionedSales(scope.teamId),
      ]);

      const presented = entries.map((entry) => presentCommissionEntry(entry, currentMonthKey));
      const totals = presented.reduce(
        (acc, entry) => ({
          gross: acc.gross + Math.round(entry.summary.gross * 100),
          received: acc.received + Math.round(entry.summary.received * 100),
          pending: acc.pending + Math.round(entry.summary.pending * 100),
          overdueCount: acc.overdueCount + entry.summary.overdueCount,
        }),
        { gross: 0, received: 0, pending: 0, overdueCount: 0 },
      );

      return new Output(true, [], [], {
        year,
        currentMonthKey,
        kpis: {
          pending: totals.pending / 100,
          received: totals.received / 100,
          gross: totals.gross / 100,
          salesCount: presented.length,
          overdueCount: totals.overdueCount,
        },
        entries: presented,
        monthly: buildMonthlySummary(
          entries.map((entry) => ({ ...entry, startMonthKey: monthKeyFromIsoDate(entry.startDate) })),
          year,
          currentMonthKey,
        ),
        members,
        uncommissionedSales: backlog.sales,
        uncommissionedSalesTotal: backlog.total,
      });
    } catch (error) {
      return unexpected("getOverview", error);
    }
  }

  async create(scope: CommissionScope, input: CommissionCreateInput): Promise<Output> {
    try {
      const invalid = await this.validateWrite(scope.teamId, input);
      if (invalid) return invalid;

      if (input.leadFinalizedId) {
        const sale = await this.repository.findUncommissionedSale(scope.teamId, input.leadFinalizedId);
        if (!sale) {
          return failure("Esta venda do CRM não existe neste time ou já tem comissão lançada.", "invalid");
        }
      }

      const { leadFinalizedId, ...data } = input;
      const entry = await this.repository.create({
        teamId: scope.teamId,
        profileId: scope.profileId,
        leadFinalizedId,
        data,
        plan: this.planFor(data),
      });
      return new Output(true, ["Comissão lançada."], [], presentCommissionEntry(entry, currentMonthKeyIn(scope.timeZone)));
    } catch (error) {
      if (error instanceof DuplicateCommissionSaleError) {
        return failure(error.message, "invalid");
      }
      return unexpected("create", error);
    }
  }

  async update(scope: CommissionScope, entryId: string, input: CommissionWriteData): Promise<Output> {
    try {
      const invalid = await this.validateWrite(scope.teamId, input);
      if (invalid) return invalid;

      const entry = await this.repository.update({
        teamId: scope.teamId,
        entryId,
        profileId: scope.profileId,
        data: input,
        plan: this.planFor(input),
      });
      if (!entry) return failure("Comissão não encontrada.", "not_found");
      return new Output(true, ["Comissão atualizada."], [], presentCommissionEntry(entry, currentMonthKeyIn(scope.timeZone)));
    } catch (error) {
      return unexpected("update", error);
    }
  }

  async remove(scope: CommissionScope, entryId: string): Promise<Output> {
    try {
      const deleted = await this.repository.delete(scope.teamId, entryId);
      if (!deleted) return failure("Comissão não encontrada.", "not_found");
      return new Output(true, ["Comissão excluída."], [], { id: entryId });
    } catch (error) {
      return unexpected("remove", error);
    }
  }

  async setInstallmentReceived(
    scope: CommissionScope,
    entryId: string,
    installmentNumber: number,
    received: boolean,
  ): Promise<Output> {
    try {
      const current = await this.repository.findById(scope.teamId, entryId);
      if (!current) return failure("Comissão não encontrada.", "not_found");
      if (current.isAdvanced) {
        return failure("Comissão antecipada já conta como recebida. Edite a antecipação para mudar.", "invalid");
      }

      const entry = await this.repository.setInstallmentReceived({
        teamId: scope.teamId,
        entryId,
        number: installmentNumber,
        receivedAt: received ? new Date() : null,
      });
      if (!entry) return failure("Parcela não encontrada.", "not_found");
      return new Output(
        true,
        [received ? "Parcela marcada como recebida." : "Parcela voltou para pendente."],
        [],
        presentCommissionEntry(entry, currentMonthKeyIn(scope.timeZone)),
      );
    } catch (error) {
      return unexpected("setInstallmentReceived", error);
    }
  }

  private planFor(data: CommissionWriteData) {
    return buildInstallmentPlan({
      saleAmount: data.saleAmount,
      commissionPercent: data.commissionPercent,
      startMonthKey: monthKeyFromIsoDate(data.startDate),
    });
  }

  /** SDR e closer precisam ser membros do time. */
  private async validateWrite(teamId: string, data: CommissionWriteData): Promise<Output | null> {
    const members = await this.repository.listTeamMembers(teamId);
    const memberIds = new Set(members.map((member) => member.id));
    if (!memberIds.has(data.closerId)) {
      return failure("O closer precisa ser um membro deste time.", "invalid");
    }
    if (data.sdrId && !memberIds.has(data.sdrId)) {
      return failure("O SDR precisa ser um membro deste time.", "invalid");
    }
    if (data.isAdvanced && data.advanceFeePercent === null) {
      return failure("Informe a taxa da antecipação.", "invalid");
    }
    return null;
  }
}

export const commissionUseCase = new CommissionUseCase(commissionRepository);
