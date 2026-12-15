import { API_CLIENT_BASE } from "@/lib/route-map";
import type {
  CommissionEntry,
  CommissionOverview,
  CommissionPayload,
  CreateCommissionPayload,
} from "../context/ComissoesTypes";
import type { CommissionRequestScope, IComissoesService } from "./IComissoesService";

type ApiOutput<T> = { isValid: boolean; errorMessages?: string[]; result: T };

async function request<T>(
  scope: CommissionRequestScope,
  path: string,
  init: { method?: string; body?: unknown } = {},
  fallbackError: string,
): Promise<T> {
  const response = await fetch(`${API_CLIENT_BASE}/commissions${path}`, {
    method: init.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      "x-supabase-user-id": scope.supabaseId,
      "x-team-id": scope.teamId,
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });

  let json: ApiOutput<T> | null = null;
  try {
    json = (await response.json()) as ApiOutput<T>;
  } catch {
    json = null;
  }
  if (!json?.isValid) throw new Error(json?.errorMessages?.[0] ?? fallbackError);
  return json.result;
}

class ComissoesService implements IComissoesService {
  getOverview(scope: CommissionRequestScope, year: number): Promise<CommissionOverview> {
    return request(scope, `?year=${year}`, {}, "Não foi possível carregar as comissões.");
  }

  create(scope: CommissionRequestScope, payload: CreateCommissionPayload): Promise<CommissionEntry> {
    return request(scope, "", { method: "POST", body: payload }, "Não foi possível lançar a comissão.");
  }

  update(scope: CommissionRequestScope, entryId: string, payload: CommissionPayload): Promise<CommissionEntry> {
    return request(scope, `/${entryId}`, { method: "PATCH", body: payload }, "Não foi possível salvar a comissão.");
  }

  async remove(scope: CommissionRequestScope, entryId: string): Promise<void> {
    await request(scope, `/${entryId}`, { method: "DELETE" }, "Não foi possível excluir a comissão.");
  }

  setInstallmentReceived(
    scope: CommissionRequestScope,
    entryId: string,
    installmentNumber: number,
    received: boolean,
  ): Promise<CommissionEntry> {
    return request(
      scope,
      `/${entryId}/installments/${installmentNumber}`,
      { method: "PATCH", body: { received } },
      "Não foi possível atualizar a parcela.",
    );
  }
}

export const comissoesService: IComissoesService = new ComissoesService();
