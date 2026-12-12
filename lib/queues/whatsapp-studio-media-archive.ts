import { QueueClient } from "@vercel/queue"

/**
 * Arquivamento da mídia recebida no WhatsApp Studio (download + upload no bucket) fora do
 * request do webhook da D-API, que precisa responder 2xx rápido.
 * Região fixa em `gru1` para alinhar com `vercel.json` / Fluid Compute.
 */
export const WHATSAPP_STUDIO_MEDIA_ARCHIVE_TOPIC = "whatsapp-studio-media-archive"

/** Retenção máxima documentada pela Vercel Queues (7 dias). */
export const WHATSAPP_STUDIO_MEDIA_ARCHIVE_RETENTION_SECONDS = 60 * 60 * 24 * 7

export type WhatsAppStudioMediaArchivePayload = {
  teamId: string
  conversationId: string
  messageId: string
  sourceUrl: string
  mimeType: string | null
  fileName: string | null
}

const queue = new QueueClient({ region: "gru1" })

export function buildWhatsAppStudioMediaArchiveIdempotencyKey(
  payload: Pick<WhatsAppStudioMediaArchivePayload, "teamId" | "messageId">,
): string {
  return `${payload.teamId}:${payload.messageId}`
}

export async function publishWhatsAppStudioMediaArchive(
  payload: WhatsAppStudioMediaArchivePayload,
  options?: { idempotencyKey?: string },
): Promise<{ messageId: string | null }> {
  return queue.send(WHATSAPP_STUDIO_MEDIA_ARCHIVE_TOPIC, payload, {
    idempotencyKey: options?.idempotencyKey ?? buildWhatsAppStudioMediaArchiveIdempotencyKey(payload),
    retentionSeconds: WHATSAPP_STUDIO_MEDIA_ARCHIVE_RETENTION_SECONDS,
  })
}

export const { handleCallback: handleWhatsAppStudioMediaArchiveCallback } = queue
