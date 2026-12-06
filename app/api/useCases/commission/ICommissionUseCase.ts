import type { Output } from "@/lib/output";
import type { CommissionWriteData } from "@/app/api/infra/data/repositories/commission/ICommissionRepository";

export type CommissionScope = {
  teamId: string;
  profileId: string;
  /** Fuso do usuário, para decidir o mês corrente (parcela atrasada ou do mês). */
  timeZone: string;
};

/** Código no `result` de um Output inválido, para a rota escolher o status HTTP. */
export type CommissionErrorCode = "not_found" | "invalid";

export type CommissionCreateInput = CommissionWriteData & { leadFinalizedId: string | null };

export interface ICommissionUseCase {
  getOverview(scope: CommissionScope, year: number): Promise<Output>;
  create(scope: CommissionScope, input: CommissionCreateInput): Promise<Output>;
  update(scope: CommissionScope, entryId: string, input: CommissionWriteData): Promise<Output>;
  remove(scope: CommissionScope, entryId: string): Promise<Output>;
  setInstallmentReceived(
    scope: CommissionScope,
    entryId: string,
    installmentNumber: number,
    received: boolean,
  ): Promise<Output>;
}
