import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeWhatsAppStudioConfigUseCase } from "@/app/api/useCases/whatsappStudio/BackofficeWhatsAppStudioConfigUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const updateSchema = z.object({
  apiKey: z.string().optional(),
  baseUrl: z.string().url("URL base inválida").optional(),
  webhookSecret: z.string().optional(),
  clearPreviousWebhookSecret: z.boolean().optional(),
  audioRecordingEnabled: z.boolean().optional(),
  audioRecordingTeamIds: z.array(z.string().uuid()).optional(),
  audioTranscriptionEnabled: z.boolean().optional(),
  audioTranscriptionTeamIds: z.array(z.string().uuid()).optional(),
  audioTranscriptionUserIds: z.array(z.string().uuid()).optional(),
  whisperBaseUrl: z.string().url("URL do servidor Whisper inválida").optional(),
  whisperApiKey: z.string().optional(),
  whisperModel: z.string().max(120).optional(),
  whisperEffort: z.enum(["low", "medium", "high", "max"]).optional(),
  whisperTimeoutMs: z.number().int().min(5000).max(180000).optional(),
})

export async function GET(request: NextRequest) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const output = await backofficeWhatsAppStudioConfigUseCase.getConfig()
    return NextResponse.json(output, { status: 200 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeWhatsAppStudioConfig][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao carregar configuração da D-API"], null),
      { status: 500 },
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })
    const denied = requireManagerAccess(auth.access)
    if (denied) return denied

    const rawBody = await request.json().catch(() => null)
    const parsed = updateSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], [parsed.error.issues[0]?.message ?? "Payload inválido"], null),
        { status: 400 },
      )
    }

    const output = await backofficeWhatsAppStudioConfigUseCase.updateConfig({
      apiKey: parsed.data.apiKey,
      baseUrl: parsed.data.baseUrl,
      webhookSecret: parsed.data.webhookSecret,
      clearPreviousWebhookSecret: parsed.data.clearPreviousWebhookSecret,
      audioRecordingEnabled: parsed.data.audioRecordingEnabled,
      audioRecordingTeamIds: parsed.data.audioRecordingTeamIds,
      audioTranscriptionEnabled: parsed.data.audioTranscriptionEnabled,
      audioTranscriptionTeamIds: parsed.data.audioTranscriptionTeamIds,
      audioTranscriptionUserIds: parsed.data.audioTranscriptionUserIds,
      whisperBaseUrl: parsed.data.whisperBaseUrl,
      whisperApiKey: parsed.data.whisperApiKey,
      whisperModel: parsed.data.whisperModel,
      whisperEffort: parsed.data.whisperEffort,
      whisperTimeoutMs: parsed.data.whisperTimeoutMs,
      actorProfileId: auth.access.profileId,
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeWhatsAppStudioConfig][PUT]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao salvar configuração da D-API"], null),
      { status: 500 },
    )
  }
}
