import { API_CLIENT_BASE } from "@/lib/route-map"
import type {
  FeatureWaitlistJoinPayload,
  FeatureWaitlistJoinResult,
  FeatureWaitlistStatusData,
} from "../context/FeatureWaitlistTypes"
import type { IFeatureWaitlistService } from "./IFeatureWaitlistService"

type ApiResponse<T> = {
  isValid?: boolean
  errorMessages?: string[]
  successMessages?: string[]
  result?: T | null
}

function resolveApiError(payload: ApiResponse<unknown> | null, fallback: string): string {
  const firstError = payload?.errorMessages?.find((msg) => Boolean(msg?.trim()))
  return firstError || fallback
}

export class FeatureWaitlistService implements IFeatureWaitlistService {
  async getStatus(featureSlug: string, teamId: string): Promise<FeatureWaitlistStatusData> {
    const params = new URLSearchParams({ featureSlug })
    const response = await fetch(`${API_CLIENT_BASE}/features/waitlist?${params.toString()}`, {
      method: "GET",
      headers: {
        "x-team-id": teamId,
      },
      cache: "no-store",
    })

    const data = (await response.json().catch(() => null)) as ApiResponse<FeatureWaitlistStatusData> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveApiError(data, "Não foi possível carregar os dados da lista de espera"))
    }

    return data.result
  }

  async join(
    payload: FeatureWaitlistJoinPayload,
    teamId: string
  ): Promise<FeatureWaitlistJoinResult> {
    const response = await fetch(`${API_CLIENT_BASE}/features/waitlist`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-team-id": teamId,
      },
      body: JSON.stringify(payload),
    })

    const data = (await response.json().catch(() => null)) as ApiResponse<FeatureWaitlistJoinResult> | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveApiError(data, "Não foi possível entrar na lista de espera"))
    }

    return data.result
  }
}

export const featureWaitlistService = new FeatureWaitlistService()
