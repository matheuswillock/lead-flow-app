import { studioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/StudioMeetRepository"
import { ProcessStudioMeetTranscriptionChunkUseCase } from "@/app/api/useCases/studioMeet/ProcessStudioMeetTranscriptionChunkUseCase"
import {
  ackAfterMaxDeliveries,
  type AckAfterMaxDeliveriesFn,
} from "@/lib/queues/queue-processing-failure"
import {
  buildStudioMeetTranscriptionIdempotencyKey,
  handleStudioMeetTranscriptionCallback,
  STUDIO_MEET_AUDIO_TRANSCRIPTION_TOPIC,
  type StudioMeetTranscriptionQueueEnvelope,
} from "@/lib/queues/studio-meet-audio-transcription"

export const maxDuration = 60

type QueueMessageMetadata = {
  messageId: string
  deliveryCount: number
  topicName?: string
  consumerGroup?: string
  region?: string
}

const defaultUseCase = new ProcessStudioMeetTranscriptionChunkUseCase(studioMeetRepository)

/**
 * Consumer push privado (trigger `queue/v2beta`, maxConcurrency: 1).
 * Route → UseCase: processa 1 chunk de áudio por vez na VPS Whisper e aciona a
 * EvaluateAndCompileStudioMeetTranscriptionUseCase quando 100% estiverem prontos.
 */
export async function processStudioMeetTranscriptionMessage(
  message: StudioMeetTranscriptionQueueEnvelope,
  metadata: QueueMessageMetadata,
  useCase: Pick<ProcessStudioMeetTranscriptionChunkUseCase, "execute"> = defaultUseCase,
  ackDeadLetter: AckAfterMaxDeliveriesFn = ackAfterMaxDeliveries,
): Promise<void> {
  if (
    !message?.roomId ||
    !message.chunkId ||
    !message.recordingSessionId ||
    typeof message.position !== "number"
  ) {
    console.error("[StudioMeetTranscriptionQueueRoute][POST] invalid envelope, acking", {
      messageId: metadata.messageId,
    })
    return
  }

  try {
    const result = await useCase.execute(message)
    if (!result.isValid) {
      const payload = result.result as { retryable?: boolean } | null
      if (payload?.retryable === false) {
        console.error("[StudioMeetTranscriptionQueueRoute][POST] permanent failure, acking", {
          messageId: metadata.messageId,
          roomId: message.roomId,
          position: message.position,
          errors: result.errorMessages,
        })
        return
      }
      throw new Error(
        result.errorMessages.join("; ") || "Falha ao transcrever chunk do Studio Meet",
      )
    }
  } catch (error) {
    console.error(
      "[StudioMeetTranscriptionQueueRoute][POST] execute failed, will retry",
      {
        messageId: metadata.messageId,
        deliveryCount: metadata.deliveryCount,
        roomId: message.roomId,
        position: message.position,
        error,
      },
    )
    const acked = await ackDeadLetter({
      deliveryCount: metadata.deliveryCount,
      topic: STUDIO_MEET_AUDIO_TRANSCRIPTION_TOPIC,
      idempotencyKey: buildStudioMeetTranscriptionIdempotencyKey(message),
      payload: message,
      lastError: error,
    })
    if (acked) return
    throw error
  }
}

export const POST = handleStudioMeetTranscriptionCallback(
  (message: StudioMeetTranscriptionQueueEnvelope, metadata: QueueMessageMetadata) =>
    processStudioMeetTranscriptionMessage(message, metadata),
  {
    retry: (_error: unknown, metadata: QueueMessageMetadata) => ({
      afterSeconds: Math.min(30 * Math.max(1, metadata.deliveryCount), 300),
    }),
  },
)
