import { API_CLIENT_BASE } from "@/lib/route-map"
import type { DialerAgentLiveStatus, DialerAgentProxyRequest } from "@/lib/dialer-provider/contracts"
import type {
  DialerOperatorLeadData,
  DialerOperatorSessionData,
} from "../context/DialerOperatorTypes"
import type { IDialerOperatorService } from "./IDialerOperatorService"

interface ApiResponse<T> {
  isValid?: boolean
  errorMessages?: string[]
  result?: T | null
}

function resolveError(payload: ApiResponse<unknown> | null, fallback: string): string {
  const msg = payload?.errorMessages?.find((item) => Boolean(item?.trim()))
  return msg || fallback
}

export class DialerOperatorService implements IDialerOperatorService {
  async getSession(teamId: string): Promise<DialerOperatorSessionData> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/operator/session`, {
      method: "GET",
      headers: { "x-team-id": teamId },
      cache: "no-store",
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerOperatorSessionData> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar a sessão da discadora."))
    }
    return data.result
  }

  async getStatus(teamId: string): Promise<DialerAgentLiveStatus> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/operator/status`, {
      method: "GET",
      headers: { "x-team-id": teamId },
      cache: "no-store",
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerAgentLiveStatus> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível consultar o estado do operador."))
    }
    return data.result
  }

  async executeProxy(teamId: string, request: DialerAgentProxyRequest): Promise<unknown> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/operator/proxy`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-team-id": teamId,
      },
      body: JSON.stringify(request),
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<unknown> | null
    if (!response.ok || !data?.isValid) {
      throw new Error(resolveError(data, "Não foi possível executar o comando na discadora."))
    }
    return data.result
  }

  async findLeadByPhone(teamId: string, phone: string): Promise<DialerOperatorLeadData | null> {
    const params = new URLSearchParams({ phone })
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/operator/lead?${params.toString()}`,
      {
        method: "GET",
        headers: { "x-team-id": teamId },
        cache: "no-store",
      },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerOperatorLeadData | null> | null
    if (!response.ok || !data?.isValid) {
      throw new Error(resolveError(data, "Não foi possível localizar o lead pelo telefone."))
    }
    return data.result ?? null
  }

  async upsertLead(
    teamId: string,
    input: {
      leadId?: string | null
      name: string
      phone: string
      email?: string | null
      notes?: string | null
    },
  ): Promise<DialerOperatorLeadData> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/operator/lead`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-team-id": teamId,
      },
      body: JSON.stringify(input),
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerOperatorLeadData> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível salvar a ficha do lead."))
    }
    return data.result
  }

  async getRecordingAccess(teamId: string, callIdOrSid: string): Promise<{ readonly url: string }> {
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/operator/recordings/${encodeURIComponent(callIdOrSid)}`,
      {
        method: "GET",
        headers: { "x-team-id": teamId },
        cache: "no-store",
      },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<{ url: string }> | null
    if (!response.ok || !data?.isValid || !data.result?.url) {
      throw new Error(resolveError(data, "Gravação indisponível para esta ligação."))
    }
    return { url: data.result.url }
  }

  async syncQualificationToLead(
    teamId: string,
    input: {
      readonly leadId?: string | null
      readonly phone?: string | null
      readonly callId?: string | null
      readonly qualificationName?: string | null
      readonly isConversion?: boolean
      readonly scheduleAt?: string | null
      readonly note?: string | null
    },
  ): Promise<void> {
    await fetch(`${API_CLIENT_BASE}/discador/operator/qualify-sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-team-id": teamId,
      },
      body: JSON.stringify(input),
    }).catch(() => null)
  }
}

export const dialerOperatorService = new DialerOperatorService()
