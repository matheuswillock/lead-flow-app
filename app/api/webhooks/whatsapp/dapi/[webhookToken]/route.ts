import { NextRequest, NextResponse } from "next/server"
import {
  processDApiWebhookUseCase,
  type DApiWebhookPayload,
} from "@/app/api/useCases/whatsappStudio/ProcessDApiWebhookUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ webhookToken: string }> },
) {
  try {
    const { webhookToken } = await params
    const payload = (await request.json().catch(() => null)) as DApiWebhookPayload | null

    if (!payload || typeof payload !== "object") {
      return NextResponse.json(
        new Output(false, [], ["Payload inválido"], null),
        { status: 400 },
      )
    }

    const output = await processDApiWebhookUseCase.execute(webhookToken, payload)
    if (!output.isValid) {
      // 404 encerra retentativas da D-API quando o token/sessão não existe.
      return NextResponse.json(output, { status: 404 })
    }

    return NextResponse.json(output, { status: 200 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[WhatsAppStudioDApiWebhook][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao processar webhook D-API"], null),
      { status: 500 },
    )
  }
}
