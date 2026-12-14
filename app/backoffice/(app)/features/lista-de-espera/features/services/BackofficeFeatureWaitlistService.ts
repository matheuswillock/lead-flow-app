import { API_CLIENT_BASE } from "@/lib/route-map"
import type { BackofficeWaitlistOverviewData } from "../context/BackofficeFeatureWaitlistTypes"
import type { IBackofficeFeatureWaitlistService } from "./IBackofficeFeatureWaitlistService"

type ApiResponse<T> = {
  isValid?: boolean
  errorMessages?: string[]
  result?: T | null
}

function resolveApiError(payload: ApiResponse<unknown> | null, fallback: string): string {
  const firstError = payload?.errorMessages?.find((message) => Boolean(message?.trim()))
  return firstError || fallback
}

export class BackofficeFeatureWaitlistService implements IBackofficeFeatureWaitlistService {
  async getOverview(featureId?: string | null): Promise<BackofficeWaitlistOverviewData> {
    const query = new URLSearchParams()
    if (featureId?.trim()) {
      query.set("featureId", featureId.trim())
    }
    const suffix = query.toString() ? `?${query.toString()}` : ""
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/features/waitlist${suffix}`, {
      method: "GET",
      cache: "no-store",
    })

    const data = (await response.json().catch(() => null)) as
      | ApiResponse<BackofficeWaitlistOverviewData>
      | null
    if (!response.ok || !data?.isValid || !data.result) {
      throw new Error(resolveApiError(data, "Erro ao carregar lista de espera"))
    }
    return data.result
  }

  async removeEntry(id: string): Promise<void> {
    const response = await fetch(
      `${API_CLIENT_BASE}/backoffice/features/waitlist/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
      }
    )

    const data = (await response.json().catch(() => null)) as ApiResponse<{ id: string }> | null
    if (!response.ok || !data?.isValid) {
      throw new Error(resolveApiError(data, "Erro ao remover inscrição da lista de espera"))
    }
  }
}

export const backofficeFeatureWaitlistService = new BackofficeFeatureWaitlistService()
