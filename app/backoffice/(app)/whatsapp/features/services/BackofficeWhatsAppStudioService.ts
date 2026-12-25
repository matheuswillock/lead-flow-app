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

  async searchTeams(query: string): Promise<Array<{ id: string; name: string }>> {
    const params = new URLSearchParams({ q: query })
    const response = await fetch(
      `${API_CLIENT_BASE}/backoffice/team-email-limit-grants?${params.toString()}`,
      { cache: "no-store" },
    )
    const payload = (await response.json()) as OutputEnvelope<{
      teams: Array<{ id: string; name: string }>
    }>
    if (!response.ok || !payload.isValid || !payload.result) {
      throw new Error(payload.errorMessages?.[0] ?? "Não foi possível buscar os times")
    }
    return payload.result.teams
  }

  async searchUsers(
    query: string,
  ): Promise<Array<{ id: string; fullName: string | null; email: string }>> {
    const params = new URLSearchParams({ q: query })
    const response = await fetch(
      `${API_CLIENT_BASE}/backoffice/whatsapp-studio/users?${params.toString()}`,
      { cache: "no-store" },
    )
    const payload = (await response.json()) as OutputEnvelope<{
      users: Array<{ id: string; fullName: string | null; email: string }>
    }>
    if (!response.ok || !payload.isValid || !payload.result) {
      throw new Error(payload.errorMessages?.[0] ?? "Não foi possível buscar os usuários")
    }
    return payload.result.users
  }
}

export const backofficeWhatsAppStudioService = new BackofficeWhatsAppStudioService()
