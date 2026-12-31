export type BackofficeEventKey =
  | "purchase_confirmed"
  | "addon_purchased"
  | "new_opportunity"
  | "studio_signup"
  | "critical_error"
  | "waitlist_joined"

export type BackofficeEventNotifierConfigDto = {
  id: string | null
  eventKey: string
  name: string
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

export type BackofficeEventCatalogItemDto = {
  eventKey: BackofficeEventKey
  label: string
  description: string
  variables: BackofficeEventNotifierVariableDto[]
  defaultBodyTemplate: string
  discordBodyTemplate: string
  slackBodyTemplate: string
}

export type BackofficeEventNotifierDeliveryDto = {
  id: string
  configId: string | null
  configName: string | null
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
  events: BackofficeEventCatalogItemDto[]
  configs: BackofficeEventNotifierConfigDto[]
  config: BackofficeEventNotifierConfigDto
  defaultBodyTemplate: string
  discordBodyTemplate: string
  variables: BackofficeEventNotifierVariableDto[]
  deliveries: BackofficeEventNotifierDeliveryDto[]
}

export type CreateBackofficeEventNotifierPayload = {
  eventKey: BackofficeEventKey
  name: string
  isEnabled: boolean
  webhookUrl: string | null
  bodyTemplate: string
  signingSecret?: string
}

export type UpdateBackofficeEventNotifierPayload = {
  id?: string
  eventKey?: BackofficeEventKey
  name?: string
  isEnabled: boolean
  webhookUrl: string | null
  bodyTemplate: string
  signingSecret?: string
  clearSigningSecret?: boolean
}

export type TestBackofficeEventNotifierPayload = {
  configId?: string
  eventKey?: BackofficeEventKey
  configName?: string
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
