import type {
  BackofficeEventNotifierConfig,
  BackofficeEventNotifierDelivery,
  BackofficeEventNotifierDeliveryStatus,
  Prisma,
} from "@prisma/client"

export type UpsertBackofficeEventNotifierConfigInput = {
  eventKey: string
  isEnabled: boolean
  webhookUrl: string | null
  signingSecretCipher?: string | null
  signingSecretPreview?: string | null
  bodyTemplate: string
  updatedByBackofficeUserId: string | null
}

export type CreateBackofficeEventNotifierDeliveryInput = {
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
  findConfigByEventKey(eventKey: string): Promise<BackofficeEventNotifierConfig | null>
  upsertConfig(input: UpsertBackofficeEventNotifierConfigInput): Promise<BackofficeEventNotifierConfig>
  findDeliveryById(id: string): Promise<BackofficeEventNotifierDelivery | null>
  findDeliveryByIdempotencyKey(idempotencyKey: string): Promise<BackofficeEventNotifierDelivery | null>
  createDeliveryIfAbsent(
    input: CreateBackofficeEventNotifierDeliveryInput
  ): Promise<{ delivery: BackofficeEventNotifierDelivery; created: boolean }>
  claimDeliveryForProcessing(id: string): Promise<boolean>
  markDeliveryResult(input: MarkDeliveryAttemptResultInput): Promise<BackofficeEventNotifierDelivery>
  listDeliveries(eventKey: string, limit: number): Promise<BackofficeEventNotifierDelivery[]>
  listPendingDeliveries(limit: number): Promise<BackofficeEventNotifierDelivery[]>
}
