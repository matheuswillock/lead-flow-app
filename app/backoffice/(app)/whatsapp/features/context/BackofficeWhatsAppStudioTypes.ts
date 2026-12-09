export interface BackofficeDapiConfig {
  hasApiKey: boolean
  maskedApiKey: string | null
  baseUrl: string
  source: "database" | "env" | "none"
  updatedAt: string | null
}
