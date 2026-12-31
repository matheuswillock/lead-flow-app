import { after, NextResponse, type NextRequest } from "next/server"
import { dialerWebhookUseCase } from "@/app/api/useCases/dialer/DialerWebhookUseCase"
import {
  publishDialerWebhookEvent,
  type DialerWebhookQueuePayload,
} from "@/lib/queues/dialer-webhook-events"

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ webhookSecret: string }> },
) {
  console.info("[DialerWebhookRoute][POST] recebido")
  try {
    const { webhookSecret } = await context.params
    const rawPayload = await request.json().catch(() => null)
    if (!rawPayload || typeof rawPayload !== "object") {
      return NextResponse.json({ ok: true, ignored: true }, { status: 200 })
    }

    const validation = await dialerWebhookUseCase.validateAndNormalizeIngress({
      webhookSecret,
      rawPayload,
    })

    if (!validation.isValid) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })
    }

    const data = validation.result as
      | { ignored: true }
      | {
          ignored: false
          providerAccountId: string
          providerKey: string
          event: DialerWebhookQueuePayload["event"]
        }
      | null

    if (!data || data.ignored) {
      return NextResponse.json({ ok: true, ignored: true }, { status: 200 })
    }

    const queuePayload: DialerWebhookQueuePayload = {
      providerAccountId: data.providerAccountId,
      providerKey: data.providerKey,
      event: data.event,
    }

    after(async () => {
      try {
        await publishDialerWebhookEvent(queuePayload)
      } catch (publishError) {
        console.warn("[DialerWebhookRoute][POST] queue publish failed, processing inline", {
          error: publishError instanceof Error ? publishError.message : String(publishError),
          externalCallSid: queuePayload.event.externalCallSid,
        })
        await dialerWebhookUseCase.processWebhookEvent(queuePayload)
      }
    })

    return NextResponse.json({ ok: true }, { status: 200 })
  } catch (error) {
    console.error("[DialerWebhookRoute][POST]", error)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
