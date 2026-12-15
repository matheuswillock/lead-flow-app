import { API_CLIENT_BASE } from "@/lib/route-map"
import type {
  BackofficeEventNotifierConfigDto,
  BackofficeEventNotifierDeliveryDto,
  BackofficeEventNotifierOverviewDto,
  CreateBackofficeEventNotifierPayload,
  TestBackofficeEventNotifierPayload,
  TestBackofficeEventNotifierResultDto,
  UpdateBackofficeEventNotifierPayload,
} from "../context/BackofficeEventNotifierTypes"
import type { IBackofficeEventNotifierService } from "./IBackofficeEventNotifierService"

interface BackofficeApiOutput<T> {
  isValid: boolean
  successMessages: string[]
  errorMessages: string[]
  result: T
}

async function parseOutput<T>(response: Response): Promise<T> {
  const json = (await response.json().catch(() => null)) as BackofficeApiOutput<T> | null
  if (!response.ok || !json || !json.isValid) {
    const message = json?.errorMessages?.[0] ?? `HTTP ${response.status}`
    throw new Error(message)
  }
  return json.result
}

export class BackofficeEventNotifierService implements IBackofficeEventNotifierService {
  async getOverview(): Promise<BackofficeEventNotifierOverviewDto> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/event-notifier`, {
      method: "GET",
      cache: "no-store",
    })
    return parseOutput<BackofficeEventNotifierOverviewDto>(response)
  }

  async createConfig(
    payload: CreateBackofficeEventNotifierPayload
  ): Promise<BackofficeEventNotifierConfigDto> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/event-notifier`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    return parseOutput<BackofficeEventNotifierConfigDto>(response)
  }

  async updateConfig(
    payload: UpdateBackofficeEventNotifierPayload
  ): Promise<BackofficeEventNotifierConfigDto> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/event-notifier`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    return parseOutput<BackofficeEventNotifierConfigDto>(response)
  }

  async deleteConfig(id: string): Promise<{ id: string }> {
    const response = await fetch(
      `${API_CLIENT_BASE}/backoffice/event-notifier?id=${encodeURIComponent(id)}`,
      {
        method: "DELETE",
      }
    )
    return parseOutput<{ id: string }>(response)
  }

  async sendTest(
    payload: TestBackofficeEventNotifierPayload
  ): Promise<TestBackofficeEventNotifierResultDto> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/event-notifier/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    return parseOutput<TestBackofficeEventNotifierResultDto>(response)
  }

  async retryDelivery(deliveryId: string): Promise<BackofficeEventNotifierDeliveryDto> {
    const response = await fetch(
      `${API_CLIENT_BASE}/backoffice/event-notifier/deliveries/${encodeURIComponent(deliveryId)}/retry`,
      {
        method: "POST",
      }
    )
    return parseOutput<BackofficeEventNotifierDeliveryDto>(response)
  }
}
