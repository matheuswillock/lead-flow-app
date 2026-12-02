import type {
  CommissionEntry,
  CommissionOverview,
  CommissionPayload,
  CreateCommissionPayload,
} from "../context/ComissoesTypes";

export type CommissionRequestScope = { supabaseId: string; teamId: string };

export interface IComissoesService {
  getOverview(scope: CommissionRequestScope, year: number): Promise<CommissionOverview>;
  create(scope: CommissionRequestScope, payload: CreateCommissionPayload): Promise<CommissionEntry>;
  update(scope: CommissionRequestScope, entryId: string, payload: CommissionPayload): Promise<CommissionEntry>;
  remove(scope: CommissionRequestScope, entryId: string): Promise<void>;
  setInstallmentReceived(
    scope: CommissionRequestScope,
    entryId: string,
    installmentNumber: number,
    received: boolean,
  ): Promise<CommissionEntry>;
}
