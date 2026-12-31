import { QueueClient } from "@vercel/queue"

export const STUDIO_MEET_AUDIO_TRANSCRIPTION_TOPIC = "studio-meet-audio-transcription"
export const STUDIO_MEET_AUDIO_TRANSCRIPTION_RETENTION_SECONDS = 60 * 60 * 24 * 7

export type StudioMeetTranscriptionQueueEnvelope = {
  roomId: string
  teamId: string
  roomCode: string
  chunkId: string
  recordingSessionId: string
  /** Tag obrigatória de posição do chunk (0, 1, 2, ...) para ordenação e compilação */
  position: number
  /** Quantidade total de chunks esperados para esta gravação */
  totalChunks: number
  storagePath: string
  mimeType: string
}

const queue = new QueueClient({ region: "gru1" })

export function buildStudioMeetTranscriptionIdempotencyKey(
  payload: Pick<
    StudioMeetTranscriptionQueueEnvelope,
    "roomId" | "recordingSessionId" | "position"
  >,
): string {
  return `${payload.roomId}:${payload.recordingSessionId}:${payload.position}`
}

export async function publishStudioMeetTranscriptionChunk(
  payload: StudioMeetTranscriptionQueueEnvelope,
  options?: { idempotencyKey?: string },
): Promise<{ messageId: string | null }> {
  return queue.send(STUDIO_MEET_AUDIO_TRANSCRIPTION_TOPIC, payload, {
    idempotencyKey:
      options?.idempotencyKey ?? buildStudioMeetTranscriptionIdempotencyKey(payload),
    retentionSeconds: STUDIO_MEET_AUDIO_TRANSCRIPTION_RETENTION_SECONDS,
  })
}

export const { handleCallback: handleStudioMeetTranscriptionCallback } = queue
