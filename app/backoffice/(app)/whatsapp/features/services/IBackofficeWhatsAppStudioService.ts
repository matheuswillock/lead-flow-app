import type {
  BackofficeDapiConfig,
  SaveBackofficeDapiConfigInput,
} from "../context/BackofficeWhatsAppStudioTypes"

export interface IBackofficeWhatsAppStudioService {
  getConfig(): Promise<BackofficeDapiConfig>
  saveConfig(input: SaveBackofficeDapiConfigInput): Promise<BackofficeDapiConfig>
  searchTeams(query: string): Promise<Array<{ id: string; name: string }>>
  searchUsers(query: string): Promise<Array<{ id: string; fullName: string | null; email: string }>>
}
