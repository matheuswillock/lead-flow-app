import { API_CLIENT_BASE } from "@/lib/route-map"
import type {
  BackofficeDapiConfig,
  SaveBackofficeDapiConfigInput,
} from "../context/BackofficeWhatsAppStudioTypes"
import type { IBackofficeWhatsAppStudioService } from "./IBackofficeWhatsAppStudioService"

type OutputEnvelope<T> = {
  isValid: boolean
  successMessages?: string[]
  errorMessages?: string[]
  result: T | null
}

export class BackofficeWhatsAppStudioService implements IBackofficeWhatsAppStudioService {
  async getConfig(): Promise<BackofficeDapiConfig> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/whatsapp-studio/config`, {
      cache: "no-store",
    })
    const payload = (await response.json()) as OutputEnvelope<BackofficeDapiConfig>
    if (!response.ok || !payload.isValid || !payload.result) {
      throw new Error(payload.errorMessages?.[0] ?? "Não foi possível carregar a configuração")
    }
    return payload.result
  }

  async saveConfig(input: SaveBackofficeDapiConfigInput): Promise<BackofficeDapiConfig> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/whatsapp-studio/config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    })
    const payload = (await response.json()) as OutputEnvelope<BackofficeDapiConfig>
    if (!response.ok || !payload.isValid || !payload.result) {
      throw new Error(payload.errorMessages?.[0] ?? "Não foi possível salvar a configuração")
    }
    return payload.result
  }
}

export const backofficeWhatsAppStudioService = new BackofficeWhatsAppStudioService()
