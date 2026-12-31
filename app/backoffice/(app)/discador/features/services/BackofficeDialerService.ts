import { API_CLIENT_BASE } from "@/lib/route-map"
import type {
  BackofficeDialerAccountSummary,
  BackofficeDialerMatrixRow,
  BackofficeDialerOverview,
  BackofficeDialerTeamConfigRow,
} from "../context/BackofficeDialerTypes"
import type { IBackofficeDialerService } from "./IBackofficeDialerService"

interface ApiResponse<T> {
  isValid?: boolean
  errorMessages?: string[]
  result?: T | null
}

function resolveError(payload: ApiResponse<unknown> | null, fallback: string): string {
  const msg = payload?.errorMessages?.find((item) => Boolean(item?.trim()))
  return msg || fallback
}

export class BackofficeDialerService implements IBackofficeDialerService {
  async getOverview(): Promise<BackofficeDialerOverview> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/dialer/overview`, {
      method: "GET",
      cache: "no-store",
    })
    const data = (await res.json().catch(() => null)) as ApiResponse<BackofficeDialerOverview> | null
    if (!res.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar visão geral do backoffice."))
    }
    return data.result
  }

  async listAccounts(): Promise<readonly BackofficeDialerAccountSummary[]> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/dialer/accounts`, {
      method: "GET",
      cache: "no-store",
    })
    const data = (await res.json().catch(() => null)) as ApiResponse<BackofficeDialerAccountSummary[]> | null
    if (!res.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível listar contas da discadora."))
    }
    return data.result
  }

  async listTeams(): Promise<readonly BackofficeDialerTeamConfigRow[]> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/dialer/teams`, {
      method: "GET",
      cache: "no-store",
    })
    const data = (await res.json().catch(() => null)) as ApiResponse<BackofficeDialerTeamConfigRow[]> | null
    if (!res.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível listar times configurados."))
    }
    return data.result
  }

  async getMatrix(): Promise<readonly BackofficeDialerMatrixRow[]> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/dialer/matrix`, {
      method: "GET",
      cache: "no-store",
    })
    const data = (await res.json().catch(() => null)) as ApiResponse<{
      items: BackofficeDialerMatrixRow[]
    }> | null
    if (!res.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível gerar a matriz comparativa."))
    }
    return data.result.items
  }

  async toggleTeam(teamId: string, isEnabled: boolean): Promise<void> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/dialer/teams/${encodeURIComponent(teamId)}/toggle`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isEnabled }),
    })
    const data = (await res.json().catch(() => null)) as ApiResponse<unknown> | null
    if (!res.ok || !data?.isValid) {
      throw new Error(resolveError(data, "Erro ao alterar disponibilidade da discadora do time."))
    }
  }

  async syncPool(accountId: string): Promise<void> {
    const res = await fetch(
      `${API_CLIENT_BASE}/backoffice/dialer/accounts/${encodeURIComponent(accountId)}/sync-pool`,
      { method: "POST" },
    )
    const data = (await res.json().catch(() => null)) as ApiResponse<unknown> | null
    if (!res.ok || !data?.isValid) {
      throw new Error(resolveError(data, "Erro ao sincronizar pool de licenças."))
    }
  }
}

export const backofficeDialerService = new BackofficeDialerService()
