import { QueueClient } from "@vercel/queue"

/**
 * Transcrição sob demanda de áudios já enviados no WhatsApp Studio via VPS Whisper.
 * Região fixa em `gru1` para alinhar com `vercel.json` / Fluid Compute.
 */
export const WHATSAPP_STUDIO_AUDIO_TRANSCRIPTION_TOPIC =
  "whatsapp-studio-audio-transcription"

/** Retenção máxima documentada pela Vercel Queues (7 dias). */
export const WHATSAPP_STUDIO_AUDIO_TRANSCRIPTION_RETENTION_SECONDS = 60 * 60 * 24 * 7

export type WhatsAppStudioAudioTranscriptionPayload = {
  teamId: string
  conversationId: string
  messageId: string
  requestedByProfileId: string
  attempt?: number
}

const queue = new QueueClient({ region: "gru1" })

export function buildWhatsAppStudioAudioTranscriptionIdempotencyKey(
  payload: Pick<WhatsAppStudioAudioTranscriptionPayload, "teamId" | "messageId" | "attempt">,
): string {
  return payload.attempt && payload.attempt > 1
    ? `${payload.teamId}:${payload.messageId}:attempt:${payload.attempt}`
    : `${payload.teamId}:${payload.messageId}`
}

export async function publishWhatsAppStudioAudioTranscription(
  payload: WhatsAppStudioAudioTranscriptionPayload,
  options?: { idempotencyKey?: string },
): Promise<{ messageId: string | null }> {
  return queue.send(WHATSAPP_STUDIO_AUDIO_TRANSCRIPTION_TOPIC, payload, {
    idempotencyKey:
      options?.idempotencyKey ?? buildWhatsAppStudioAudioTranscriptionIdempotencyKey(payload),
    retentionSeconds: WHATSAPP_STUDIO_AUDIO_TRANSCRIPTION_RETENTION_SECONDS,
  })
}

export const { handleCallback: handleWhatsAppStudioAudioTranscriptionCallback } = queue
