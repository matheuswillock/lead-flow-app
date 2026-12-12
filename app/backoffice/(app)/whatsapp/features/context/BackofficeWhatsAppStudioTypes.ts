export type BackofficeConfigSource = "database" | "env" | "none"

export interface BackofficeDapiConfig {
  hasApiKey: boolean
  maskedApiKey: string | null
  baseUrl: string
  source: BackofficeConfigSource
  hasWebhookSecret: boolean
  maskedWebhookSecret: string | null
  webhookSecretSource: BackofficeConfigSource
  hasPreviousWebhookSecret: boolean
  updatedAt: string | null
}

export interface SaveBackofficeDapiConfigInput {
  apiKey?: string
  baseUrl: string
  webhookSecret?: string
  clearPreviousWebhookSecret?: boolean
}
