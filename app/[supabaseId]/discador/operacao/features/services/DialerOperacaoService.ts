import type {
  DialerCampaign,
  DialerCreateCampaignInput,
  DialerMailingList,
  DialerQualification,
  DialerUpdateCampaignInput,
} from "@/lib/dialer-provider/contracts"
import { API_CLIENT_BASE } from "@/lib/route-map"
import type {
  DialerSgsAgentSummaryItem,
  DialerSgsCallsPage,
  DialerSgsLoginSnapshotItem,
  DialerSgsRecordingAccess,
} from "../context/DialerOperacaoTypes"
import type {
  DialerSgsCallsQuery,
  IDialerOperacaoService,
} from "./IDialerOperacaoService"

interface ApiResponse<T> {
  isValid?: boolean
  errorMessages?: string[]
  result?: T | null
}

function resolveError(payload: ApiResponse<unknown> | null, fallback: string): string {
  const msg = payload?.errorMessages?.find((item) => Boolean(item?.trim()))
  return msg || fallback
}

export class DialerOperacaoService implements IDialerOperacaoService {
  async listCalls(teamId: string, query: DialerSgsCallsQuery): Promise<DialerSgsCallsPage> {
    const params = new URLSearchParams({
      page: String(query.page),
      pageSize: String(query.pageSize),
    })
    if (query.search?.trim()) {
      params.set("search", query.search.trim())
    }

    const response = await fetch(`${API_CLIENT_BASE}/discador/sgs/calls?${params.toString()}`, {
      method: "GET",
      headers: { "x-team-id": teamId },
      cache: "no-store",
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerSgsCallsPage> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar as ligações da discadora."))
    }
    return data.result
  }

  async listCampaigns(teamId: string): Promise<readonly DialerCampaign[]> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/sgs/campaigns`, {
      method: "GET",
      headers: { "x-team-id": teamId },
      cache: "no-store",
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerCampaign[]> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar as campanhas do time."))
    }
    return data.result
  }

  async listLists(teamId: string): Promise<readonly DialerMailingList[]> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/sgs/lists`, {
      method: "GET",
      headers: { "x-team-id": teamId },
      cache: "no-store",
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerMailingList[]> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar os mailings do time."))
    }
    return data.result
  }

  async listQualifications(teamId: string): Promise<readonly DialerQualification[]> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/sgs/qualifications`, {
      method: "GET",
      headers: { "x-team-id": teamId },
      cache: "no-store",
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerQualification[]> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar as qualificações."))
    }
    return data.result
  }

  async listAgents(teamId: string): Promise<readonly DialerSgsAgentSummaryItem[]> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/sgs/agents`, {
      method: "GET",
      headers: { "x-team-id": teamId },
      cache: "no-store",
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<{
      items: DialerSgsAgentSummaryItem[]
    }> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar os agentes da discadora."))
    }
    return data.result.items
  }

  async listLoginSnapshots(teamId: string): Promise<readonly DialerSgsLoginSnapshotItem[]> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/sgs/login`, {
      method: "GET",
      headers: { "x-team-id": teamId },
      cache: "no-store",
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<{
      items: DialerSgsLoginSnapshotItem[]
    }> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar o histórico de jornada."))
    }
    return data.result.items
  }

  async getRecordingAccess(teamId: string, callLogId: string): Promise<DialerSgsRecordingAccess> {
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/sgs/recordings/${encodeURIComponent(callLogId)}`,
      {
        method: "GET",
        headers: { "x-team-id": teamId },
        cache: "no-store",
      },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerSgsRecordingAccess> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar a gravação da ligação."))
    }
    return data.result
  }

  async createCampaign(
    teamId: string,
    input: DialerCreateCampaignInput,
  ): Promise<DialerCampaign> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/sgs/campaigns`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-team-id": teamId,
      },
      body: JSON.stringify(input),
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerCampaign> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível criar a campanha."))
    }
    return data.result
  }

  async updateCampaign(
    teamId: string,
    campaignId: number,
    input: DialerUpdateCampaignInput,
  ): Promise<DialerCampaign> {
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/sgs/campaigns/${encodeURIComponent(String(campaignId))}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-team-id": teamId,
        },
        body: JSON.stringify(input),
      },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerCampaign> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível atualizar a campanha."))
    }
    return data.result
  }
}

export const dialerOperacaoService = new DialerOperacaoService()
