import {
  archiveInboundMediaUseCase,
  type ArchiveInboundMediaUseCase,
} from "@/app/api/useCases/whatsappStudio/ArchiveInboundMediaUseCase"
import {
  buildWhatsAppStudioMediaArchiveIdempotencyKey,
  handleWhatsAppStudioMediaArchiveCallback,
  WHATSAPP_STUDIO_MEDIA_ARCHIVE_TOPIC,
  type WhatsAppStudioMediaArchivePayload,
} from "@/lib/queues/whatsapp-studio-media-archive"
import {
  ackAfterMaxDeliveries,
  type AckAfterMaxDeliveriesFn,
} from "@/lib/queues/queue-processing-failure"

export const maxDuration = 60

type QueueMessageMetadata = {
  messageId: string
  deliveryCount: number
  topicName?: string
  consumerGroup?: string
  region?: string
}

/**
 * Consumer push privado (trigger `queue/v2beta`, maxConcurrency: 2).
 * Route → UseCase: baixa a mídia recebida e a guarda no bucket privado do WhatsApp.
 */
export async function processWhatsAppStudioMediaArchiveMessage(
  message: WhatsAppStudioMediaArchivePayload,
  metadata: QueueMessageMetadata,
  useCase: Pick<ArchiveInboundMediaUseCase, "execute"> = archiveInboundMediaUseCase,
  ackDeadLetter: AckAfterMaxDeliveriesFn = ackAfterMaxDeliveries,
): Promise<void> {
  if (!message?.teamId || !message.conversationId || !message.messageId || !message.sourceUrl) {
    console.error("[WhatsAppStudioMediaArchiveQueueRoute][POST] invalid payload, acking", {
      messageId: metadata.messageId,
    })
    return
  }

  try {
    const result = await useCase.execute(message)
    if (!result.isValid) {
      throw new Error(result.errorMessages.join("; ") || "Falha ao arquivar mídia do WhatsApp Studio")
    }
  } catch (error) {
    console.error("[WhatsAppStudioMediaArchiveQueueRoute][POST] execute failed, will retry", {
      messageId: metadata.messageId,
      deliveryCount: metadata.deliveryCount,
      teamId: message.teamId,
      error,
    })
    const acked = await ackDeadLetter({
      deliveryCount: metadata.deliveryCount,
      topic: WHATSAPP_STUDIO_MEDIA_ARCHIVE_TOPIC,
      idempotencyKey: buildWhatsAppStudioMediaArchiveIdempotencyKey(message),
      payload: message,
      lastError: error,
    })
    if (acked) return
    throw error
  }
}

export const POST = handleWhatsAppStudioMediaArchiveCallback(
  (message: WhatsAppStudioMediaArchivePayload, metadata: QueueMessageMetadata) =>
    processWhatsAppStudioMediaArchiveMessage(message, metadata),
  {
    retry: (_error: unknown, metadata: QueueMessageMetadata) => ({
      afterSeconds: Math.min(60 * Math.max(1, metadata.deliveryCount), 300),
    }),
  },
)
