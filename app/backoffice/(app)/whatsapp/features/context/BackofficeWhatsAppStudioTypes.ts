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
  audioRecordingEnabled: boolean
  audioRecordingTeams: Array<{ id: string; name: string }>
  audioTranscriptionEnabled: boolean
  audioTranscriptionTeams: Array<{ id: string; name: string }>
  audioTranscriptionUsers: Array<{ id: string; fullName: string | null; email: string }>
  updatedAt: string | null
}

export interface SaveBackofficeDapiConfigInput {
  apiKey?: string
  baseUrl: string
  webhookSecret?: string
  clearPreviousWebhookSecret?: boolean
  audioRecordingEnabled?: boolean
  audioRecordingTeamIds?: string[]
  audioTranscriptionEnabled?: boolean
  audioTranscriptionTeamIds?: string[]
  audioTranscriptionUserIds?: string[]
}
