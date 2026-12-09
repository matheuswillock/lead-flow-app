import type { BackofficeDapiConfig } from "../context/BackofficeWhatsAppStudioTypes"

export interface IBackofficeWhatsAppStudioService {
  getConfig(): Promise<BackofficeDapiConfig>
  saveConfig(input: { apiKey?: string; baseUrl: string }): Promise<BackofficeDapiConfig>
}
