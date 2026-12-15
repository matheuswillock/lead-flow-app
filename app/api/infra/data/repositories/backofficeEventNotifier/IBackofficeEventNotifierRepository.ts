import type {
  BackofficeEventNotifierConfig,
  BackofficeEventNotifierDelivery,
  BackofficeEventNotifierDeliveryStatus,
  Prisma,
} from "@prisma/client"

export type CreateBackofficeEventNotifierConfigInput = {
  eventKey: string
  name: string
  isEnabled: boolean
  webhookUrl: string | null
  signingSecretCipher?: string | null
  signingSecretPreview?: string | null
  bodyTemplate: string
  updatedByBackofficeUserId: string | null
}

export type UpdateBackofficeEventNotifierConfigRecordInput = {
  id: string
  name: string
  isEnabled: boolean
  webhookUrl: string | null
  signingSecretCipher?: string | null
  signingSecretPreview?: string | null
  bodyTemplate: string
  updatedByBackofficeUserId: string | null
}

export type CreateBackofficeEventNotifierDeliveryInput = {
  configId?: string | null
  configName?: string | null
  eventKey: string
  idempotencyKey: string
  saleOrigin: string
  targetUrl: string
  payload: Prisma.InputJsonValue
}

export type MarkDeliveryAttemptResultInput = {
  deliveryId: string
  status: BackofficeEventNotifierDeliveryStatus
  attemptCount: number
  lastStatusCode: number | null
  lastResponseBody: string | null
  lastError: string | null
  nextAttemptAt: Date | null
  sentAt: Date | null
}

export interface IBackofficeEventNotifierRepository {
  findConfigById(id: string): Promise<BackofficeEventNotifierConfig | null>
  findConfigByEventKey(eventKey: string): Promise<BackofficeEventNotifierConfig | null>
  listConfigsByEventKey(eventKey: string): Promise<BackofficeEventNotifierConfig[]>
  listEnabledConfigsByEventKey(eventKey: string): Promise<BackofficeEventNotifierConfig[]>
  listAllConfigs(): Promise<BackofficeEventNotifierConfig[]>
  createConfig(
    input: CreateBackofficeEventNotifierConfigInput
  ): Promise<BackofficeEventNotifierConfig>
  updateConfig(
    input: UpdateBackofficeEventNotifierConfigRecordInput
  ): Promise<BackofficeEventNotifierConfig>
  deleteConfig(id: string): Promise<void>
  findDeliveryById(id: string): Promise<BackofficeEventNotifierDelivery | null>
  findDeliveryByIdempotencyKey(idempotencyKey: string): Promise<BackofficeEventNotifierDelivery | null>
  createDeliveryIfAbsent(
    input: CreateBackofficeEventNotifierDeliveryInput
  ): Promise<{ delivery: BackofficeEventNotifierDelivery; created: boolean }>
  claimDeliveryForProcessing(id: string, options?: { allowSent?: boolean }): Promise<boolean>
  markDeliveryResult(input: MarkDeliveryAttemptResultInput): Promise<BackofficeEventNotifierDelivery>
  listDeliveries(eventKey: string | null, limit: number): Promise<BackofficeEventNotifierDelivery[]>
  listPendingDeliveries(limit: number): Promise<BackofficeEventNotifierDelivery[]>
}
