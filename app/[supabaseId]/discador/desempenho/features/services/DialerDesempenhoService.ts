import { API_CLIENT_BASE } from "@/lib/route-map"
import type { DialerSgsPeriodQuery } from "../../../ao-vivo/features/services/IDialerAoVivoService"
import type { DialerSgsRecordingAccess } from "../../../operacao/features/context/DialerOperacaoTypes"
import type {
  DialerAgentCallRow,
  DialerExecutiveData,
  DialerRankingRow,
} from "../context/DialerDesempenhoTypes"
import type { IDialerDesempenhoService } from "./IDialerDesempenhoService"

interface ApiResponse<T> {
  isValid?: boolean
  errorMessages?: string[]
  result?: T | null
}

function resolveError(payload: ApiResponse<unknown> | null, fallback: string): string {
  const msg = payload?.errorMessages?.find((item) => Boolean(item?.trim()))
  return msg || fallback
}

function buildPeriodQuery(period: DialerSgsPeriodQuery): string {
  return new URLSearchParams({ from: period.from, to: period.to }).toString()
}

export class DialerDesempenhoService implements IDialerDesempenhoService {
  async getRanking(teamId: string, period: DialerSgsPeriodQuery): Promise<readonly DialerRankingRow[]> {
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/sgs/ranking?${buildPeriodQuery(period)}`,
      { method: "GET", headers: { "x-team-id": teamId }, cache: "no-store" },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<{
      items: DialerRankingRow[]
    }> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar o ranking da discadora."))
    }
    return data.result.items
  }

  async getExecutive(teamId: string, period: DialerSgsPeriodQuery): Promise<DialerExecutiveData> {
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/sgs/executive?${buildPeriodQuery(period)}`,
      { method: "GET", headers: { "x-team-id": teamId }, cache: "no-store" },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerExecutiveData> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar a visão executiva."))
    }
    return data.result
  }

  async getMeetings(teamId: string, period: DialerSgsPeriodQuery): Promise<readonly DialerAgentCallRow[]> {
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/sgs/meetings?${buildPeriodQuery(period)}`,
      { method: "GET", headers: { "x-team-id": teamId }, cache: "no-store" },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<{
      items: DialerAgentCallRow[]
    }> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar as reuniões da discadora."))
    }
    return data.result.items
  }

  async getMonitoring(teamId: string, period: DialerSgsPeriodQuery): Promise<readonly DialerAgentCallRow[]> {
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/sgs/monitoring?${buildPeriodQuery(period)}`,
      { method: "GET", headers: { "x-team-id": teamId }, cache: "no-store" },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<{
      items: DialerAgentCallRow[]
    }> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar a monitoria da discadora."))
    }
    return data.result.items
  }

  async getRecordingAccess(teamId: string, callLogId: string): Promise<DialerSgsRecordingAccess> {
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/sgs/recordings/${encodeURIComponent(callLogId)}`,
      { method: "GET", headers: { "x-team-id": teamId }, cache: "no-store" },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerSgsRecordingAccess> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar a gravação."))
    }
    return data.result
  }
}

export const dialerDesempenhoService = new DialerDesempenhoService()
