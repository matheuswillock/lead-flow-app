import type {
  BackofficeDapiConfig,
  SaveBackofficeDapiConfigInput,
} from "../context/BackofficeWhatsAppStudioTypes"

export interface IBackofficeWhatsAppStudioService {
  getConfig(): Promise<BackofficeDapiConfig>
  saveConfig(input: SaveBackofficeDapiConfigInput): Promise<BackofficeDapiConfig>
}
