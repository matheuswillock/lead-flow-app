import { NextRequest, NextResponse } from "next/server"
import {
  processDApiWebhookUseCase,
  type DApiWebhookPayload,
} from "@/app/api/useCases/whatsappStudio/ProcessDApiWebhookUseCase"
import { backofficeWhatsAppStudioConfigUseCase } from "@/app/api/useCases/whatsappStudio/BackofficeWhatsAppStudioConfigUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { isValidDApiWebhookSignature } from "@/lib/whatsapp-studio/webhook-signature"

function parseJsonBody(rawBody: string): DApiWebhookPayload | null {
  try {
    return JSON.parse(rawBody) as DApiWebhookPayload
  } catch {
    return null
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ webhookToken: string }> },
) {
  try {
    const { webhookToken } = await params

    // A assinatura é do corpo exatamente como chegou: ler como texto antes de interpretar o JSON.
    const rawBody = await request.text()
    const signatureHeader = request.headers.get("x-dapi-signature")
    const secrets = await backofficeWhatsAppStudioConfigUseCase.resolveWebhookSecrets()
    if (!isValidDApiWebhookSignature(rawBody, signatureHeader, secrets)) {
      console.warn("[WhatsAppStudioDApiWebhook][POST] Assinatura inválida", {
        hasSignatureHeader: Boolean(signatureHeader),
        configuredSecretsCount: secrets.length,
      })
      return NextResponse.json(
        new Output(false, [], ["Assinatura inválida"], null),
        { status: 401 },
      )
    }

    const payload = parseJsonBody(rawBody)

    if (!payload || typeof payload !== "object") {
      return NextResponse.json(
        new Output(false, [], ["Payload inválido"], null),
        { status: 400 },
      )
    }

    const output = await processDApiWebhookUseCase.execute(webhookToken, payload)
    if (!output.isValid) {
      console.warn("[WhatsAppStudioDApiWebhook][POST] Evento rejeitado", {
        event: payload.event ?? null,
        reason: output.errorMessages[0] ?? "unknown",
      })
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
