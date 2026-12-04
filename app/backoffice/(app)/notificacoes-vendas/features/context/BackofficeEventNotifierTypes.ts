export type BackofficeEventNotifierConfigDto = {
  eventKey: string
  isEnabled: boolean
  webhookUrl: string
  hasSigningSecret: boolean
  signingSecretPreview: string | null
  bodyTemplate: string
  updatedAt: string | null
}

export type BackofficeEventNotifierVariableDto = {
  key: string
  label: string
  example: string
}

export type BackofficeEventNotifierDeliveryDto = {
  id: string
  eventKey: string
  idempotencyKey: string
  saleOrigin: string
  status: "pending" | "processing" | "sent" | "failed"
  targetUrl: string
  payload: unknown
  attemptCount: number
  lastStatusCode: number | null
  lastResponseBody: string | null
  lastError: string | null
  nextAttemptAt: string | null
  sentAt: string | null
  createdAt: string
}

export type BackofficeEventNotifierOverviewDto = {
  config: BackofficeEventNotifierConfigDto
  defaultBodyTemplate: string
  discordBodyTemplate: string
  variables: BackofficeEventNotifierVariableDto[]
  deliveries: BackofficeEventNotifierDeliveryDto[]
}

export type UpdateBackofficeEventNotifierPayload = {
  isEnabled: boolean
  webhookUrl: string | null
  bodyTemplate: string
  signingSecret?: string
  clearSigningSecret?: boolean
}

export type TestBackofficeEventNotifierPayload = {
  webhookUrl?: string
  bodyTemplate?: string
  signingSecret?: string
}

export type TestBackofficeEventNotifierResultDto = {
  ok: boolean
  statusCode: number | null
  responseBody: string | null
  delivery?: BackofficeEventNotifierDeliveryDto | null
}
