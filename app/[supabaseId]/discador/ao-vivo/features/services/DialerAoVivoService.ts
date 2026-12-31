import type { DialerRadarRulesConfig } from "@/app/api/services/dialer/IDialerRadarEvaluatorService"
import { API_CLIENT_BASE } from "@/lib/route-map"
import type {
  DialerSgsLiveData,
  DialerSgsOverviewData,
  DialerSgsRadarData,
} from "../context/DialerAoVivoTypes"
import type {
  DialerSgsPeriodQuery,
  IDialerAoVivoService,
} from "./IDialerAoVivoService"

interface ApiResponse<T> {
  isValid?: boolean
  errorMessages?: string[]
  result?: T | null
}

function resolveError(payload: ApiResponse<unknown> | null, fallback: string): string {
  const msg = payload?.errorMessages?.find((item) => Boolean(item?.trim()))
  return msg || fallback
}

function buildPeriodParams(period: DialerSgsPeriodQuery): string {
  const params = new URLSearchParams({
    from: period.from,
    to: period.to,
  })
  return params.toString()
}

export class DialerAoVivoService implements IDialerAoVivoService {
  async getOverview(teamId: string, period: DialerSgsPeriodQuery): Promise<DialerSgsOverviewData> {
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/sgs/overview?${buildPeriodParams(period)}`,
      {
        method: "GET",
        headers: { "x-team-id": teamId },
        cache: "no-store",
      },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerSgsOverviewData> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar a visão geral da discadora."))
    }
    return data.result
  }

  async getLive(teamId: string): Promise<DialerSgsLiveData> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/sgs/live`, {
      method: "GET",
      headers: { "x-team-id": teamId },
      cache: "no-store",
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerSgsLiveData> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar o monitoramento ao vivo."))
    }
    return data.result
  }

  async getRadar(teamId: string, period: DialerSgsPeriodQuery): Promise<DialerSgsRadarData> {
    const response = await fetch(
      `${API_CLIENT_BASE}/discador/sgs/radar?${buildPeriodParams(period)}`,
      {
        method: "GET",
        headers: { "x-team-id": teamId },
        cache: "no-store",
      },
    )
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerSgsRadarData> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível carregar o Radar operacional."))
    }
    return data.result
  }

  async updateRadarRules(
    teamId: string,
    rules: DialerRadarRulesConfig,
  ): Promise<DialerRadarRulesConfig> {
    const response = await fetch(`${API_CLIENT_BASE}/discador/sgs/radar/rules`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-team-id": teamId,
      },
      body: JSON.stringify({ rules }),
    })
    const data = (await response.json().catch(() => null)) as ApiResponse<DialerRadarRulesConfig> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveError(data, "Não foi possível salvar as regras do Radar."))
    }
    return data.result
  }
}

export const dialerAoVivoService = new DialerAoVivoService()
