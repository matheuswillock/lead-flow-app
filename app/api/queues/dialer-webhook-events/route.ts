import {
  dialerWebhookUseCase,
  DialerWebhookUseCase,
} from "@/app/api/useCases/dialer/DialerWebhookUseCase"
import {
  buildDialerWebhookEventIdempotencyKey,
  DIALER_WEBHOOK_EVENTS_TOPIC,
  handleDialerWebhookEventsCallback,
  type DialerWebhookQueuePayload,
} from "@/lib/queues/dialer-webhook-events"
import {
  ackAfterMaxDeliveries,
  type AckAfterMaxDeliveriesFn,
} from "@/lib/queues/queue-processing-failure"

type QueueMessageMetadata = {
  messageId: string
  deliveryCount: number
  topicName?: string
  consumerGroup?: string
  region?: string
}

export async function processDialerWebhookEventMessage(
  message: DialerWebhookQueuePayload,
  metadata: QueueMessageMetadata,
  useCase: Pick<DialerWebhookUseCase, "processWebhookEvent"> = dialerWebhookUseCase,
  ackDeadLetter: AckAfterMaxDeliveriesFn = ackAfterMaxDeliveries,
): Promise<void> {
  console.info("[DialerWebhookEventsQueueRoute][POST] mensagem recebida", {
    messageId: metadata.messageId,
    deliveryCount: metadata.deliveryCount,
    event: message?.event?.event,
    externalCallSid: message?.event?.externalCallSid,
  })

  if (!message?.providerAccountId || !message?.event?.externalCallSid) {
    console.error("[DialerWebhookEventsQueueRoute][POST] payload inválido, descartando", {
      messageId: metadata.messageId,
    })
    return
  }

  try {
    const output = await useCase.processWebhookEvent(message)
    if (!output.isValid) {
      throw new Error(output.errorMessages.join("; ") || "Falha ao processar evento da discadora")
    }
  } catch (error) {
    console.error("[DialerWebhookEventsQueueRoute][POST] falha no processamento", {
      messageId: metadata.messageId,
      deliveryCount: metadata.deliveryCount,
      error,
    })
    const acked = await ackDeadLetter({
      deliveryCount: metadata.deliveryCount,
      topic: DIALER_WEBHOOK_EVENTS_TOPIC,
      idempotencyKey: buildDialerWebhookEventIdempotencyKey(message),
      payload: message,
      lastError: error,
    })
    if (acked) return
    throw error
  }
}

export const POST = handleDialerWebhookEventsCallback(
  (message: DialerWebhookQueuePayload, metadata: QueueMessageMetadata) =>
    processDialerWebhookEventMessage(message, metadata),
  {
    retry: (_error: unknown, metadata: QueueMessageMetadata) => ({
      afterSeconds: Math.min(60 * Math.max(1, metadata.deliveryCount), 300),
    }),
  },
)
