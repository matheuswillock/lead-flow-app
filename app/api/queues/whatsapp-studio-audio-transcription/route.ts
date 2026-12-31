import {
  transcribeAudioMessageUseCase,
  type TranscribeAudioMessageUseCase,
} from "@/app/api/useCases/whatsappStudio/TranscribeAudioMessageUseCase"
import {
  buildWhatsAppStudioAudioTranscriptionIdempotencyKey,
  handleWhatsAppStudioAudioTranscriptionCallback,
  WHATSAPP_STUDIO_AUDIO_TRANSCRIPTION_TOPIC,
  type WhatsAppStudioAudioTranscriptionPayload,
} from "@/lib/queues/whatsapp-studio-audio-transcription"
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
 * Consumer push privado (trigger `queue/v2beta`, maxConcurrency: 1).
 * Route → UseCase: processa a transcrição de áudio sob demanda via VPS Whisper.
 */
export async function processWhatsAppStudioAudioTranscriptionMessage(
  message: WhatsAppStudioAudioTranscriptionPayload,
  metadata: QueueMessageMetadata,
  useCase: Pick<TranscribeAudioMessageUseCase, "processQueued"> = transcribeAudioMessageUseCase,
  ackDeadLetter: AckAfterMaxDeliveriesFn = ackAfterMaxDeliveries,
): Promise<void> {
  if (!message?.teamId || !message.conversationId || !message.messageId) {
    console.error("[WhatsAppStudioAudioTranscriptionQueueRoute][POST] invalid payload, acking", {
      messageId: metadata.messageId,
    })
    return
  }

  try {
    const result = await useCase.processQueued(message)
    if (!result.isValid) {
      throw new Error(
        result.errorMessages.join("; ") || "Falha ao transcrever áudio do WhatsApp Studio",
      )
    }
  } catch (error) {
    console.error(
      "[WhatsAppStudioAudioTranscriptionQueueRoute][POST] execute failed, will retry",
      {
        messageId: metadata.messageId,
        deliveryCount: metadata.deliveryCount,
        teamId: message.teamId,
        error,
      },
    )
    const acked = await ackDeadLetter({
      deliveryCount: metadata.deliveryCount,
      topic: WHATSAPP_STUDIO_AUDIO_TRANSCRIPTION_TOPIC,
      idempotencyKey: buildWhatsAppStudioAudioTranscriptionIdempotencyKey(message),
      payload: message,
      lastError: error,
    })
    if (acked) return
    throw error
  }
}

export const POST = handleWhatsAppStudioAudioTranscriptionCallback(
  (message: WhatsAppStudioAudioTranscriptionPayload, metadata: QueueMessageMetadata) =>
    processWhatsAppStudioAudioTranscriptionMessage(message, metadata),
  {
    retry: (_error: unknown, metadata: QueueMessageMetadata) => ({
      afterSeconds: Math.min(30 * Math.max(1, metadata.deliveryCount), 300),
    }),
  },
)
