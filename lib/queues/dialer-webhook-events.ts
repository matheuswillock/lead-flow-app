import { QueueClient } from "@vercel/queue"
import type { DialerNormalizedWebhookEvent } from "@/lib/dialer-provider/contracts"

export const DIALER_WEBHOOK_EVENTS_TOPIC = "dialer-webhook-events"

export const DIALER_WEBHOOK_EVENTS_RETENTION_SECONDS = 60 * 60 * 24 * 7

const queue = new QueueClient({ region: "gru1" })

export interface DialerWebhookQueuePayload {
  readonly providerAccountId: string
  readonly providerKey: string
  readonly event: DialerNormalizedWebhookEvent
}

export function buildDialerWebhookEventIdempotencyKey(
  payload: DialerWebhookQueuePayload,
): string {
  return `dialer:${payload.providerAccountId}:${payload.event.event}:${payload.event.externalCallSid}`
}

export async function publishDialerWebhookEvent(
  payload: DialerWebhookQueuePayload,
  options?: { idempotencyKey?: string },
): Promise<{ messageId: string | null }> {
  return queue.send(DIALER_WEBHOOK_EVENTS_TOPIC, payload, {
    idempotencyKey: options?.idempotencyKey ?? buildDialerWebhookEventIdempotencyKey(payload),
    retentionSeconds: DIALER_WEBHOOK_EVENTS_RETENTION_SECONDS,
  })
}

export const { handleCallback: handleDialerWebhookEventsCallback } = queue
