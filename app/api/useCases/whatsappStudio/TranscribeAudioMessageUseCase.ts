import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import type { IAudioTranscriptionProvider } from "@/app/api/services/whatsappStudio/transcription/IAudioTranscriptionProvider"
import { whisperAudioTranscriptionProvider } from "@/app/api/services/whatsappStudio/transcription/WhisperAudioTranscriptionProvider"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { Output } from "@/lib/output"
import {
  buildWhatsAppStudioAudioTranscriptionIdempotencyKey,
  publishWhatsAppStudioAudioTranscription,
  type WhatsAppStudioAudioTranscriptionPayload,
} from "@/lib/queues/whatsapp-studio-audio-transcription"
import { canUserRequestAudioTranscription } from "@/lib/whatsapp-studio/audio-transcription"
import { isArchivedMediaRef, resolveMediaUrl } from "@/lib/whatsapp-studio/media-archive"
import { broadcastWhatsAppStudioEvent } from "@/lib/whatsapp-studio/realtime-broadcast"
import {
  ensureWhatsAppAddonAccess,
  requireVisibleConversation,
} from "./whatsappStudioUseCaseHelpers"

const MAX_AUDIO_BYTES = 16 * 1024 * 1024
const AUDIO_FETCH_TIMEOUT_MS = 20_000
export const MAX_TRANSCRIPTION_ATTEMPTS = 3

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

async function downloadAudioBuffer(url: string, fetchImpl: FetchFn): Promise<Uint8Array | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), AUDIO_FETCH_TIMEOUT_MS)
  try {
    const response = await fetchImpl(url, { signal: controller.signal })
    if (!response.ok) return null
    const arrayBuffer = await response.arrayBuffer()
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_AUDIO_BYTES) {
      return null
    }
    return new Uint8Array(arrayBuffer)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export class TranscribeAudioMessageUseCase {
  constructor(
    private readonly repository: IWhatsAppStudioRepository = whatsAppStudioRepository,
    private readonly featureAccessService: IFeatureAccessService = new FeatureAccessService(
      new FeatureAccessRepository(),
    ),
    private readonly transcriptionProvider: IAudioTranscriptionProvider = whisperAudioTranscriptionProvider,
    private readonly publishTranscription: typeof publishWhatsAppStudioAudioTranscription = publishWhatsAppStudioAudioTranscription,
    private readonly resolveStoredMediaUrl: typeof resolveMediaUrl = resolveMediaUrl,
    private readonly broadcastEvent: typeof broadcastWhatsAppStudioEvent = broadcastWhatsAppStudioEvent,
    private readonly fetchImpl: FetchFn = fetch,
  ) {}

  async enqueueOnDemand(input: {
    access: TeamAccess
    conversationId: string
    messageId: string
    regenerate?: boolean
  }): Promise<{ output: Output; status: number }> {
    const addonError = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (addonError) return addonError

    const visible = await requireVisibleConversation(
      this.repository,
      input.access,
      input.conversationId,
    )
    if ("failure" in visible) return visible.failure

    const config = await this.repository.getBackofficeDapiConfig()
    if (
      !config ||
      !canUserRequestAudioTranscription(config, {
        teamId: input.access.teamId,
        profileId: input.access.profileId,
      })
    ) {
      return {
        output: new Output(
          false,
          [],
          ["Transcrição de áudio não está habilitada para este usuário"],
          null,
        ),
        status: 403,
      }
    }

    const message = await this.repository.findMessageForTranscription(
      input.access.teamId,
      input.messageId,
    )
    if (!message || message.conversationId !== input.conversationId || message.deletedAt) {
      return {
        output: new Output(false, [], ["Mensagem de áudio não encontrada"], null),
        status: 404,
      }
    }

    if (message.type !== "audio" || !message.mediaUrl) {
      return {
        output: new Output(
          false,
          [],
          ["Apenas mensagens de áudio já enviadas com mídia podem ser transcritas"],
          null,
        ),
        status: 400,
      }
    }

    const regenerate = input.regenerate === true
    const currentAttempts =
      message.transcriptionAttempts === 0 && message.transcriptionStatus === "completed"
        ? 1
        : (message.transcriptionAttempts ?? 0)

    if (!regenerate && message.transcriptionStatus === "completed" && message.transcription) {
      return {
        output: new Output(true, [], [], {
          transcription: message.transcription,
          transcriptionStatus: "completed",
          transcriptionError: null,
          transcribedAt: message.transcribedAt ? message.transcribedAt.toISOString() : null,
          transcriptionAttempts: currentAttempts,
          cached: true,
        }),
        status: 200,
      }
    }

    if (
      message.transcriptionStatus === "pending" ||
      message.transcriptionStatus === "processing"
    ) {
      return {
        output: new Output(true, [], [], {
          transcription: null,
          transcriptionStatus: message.transcriptionStatus,
          transcriptionError: null,
          transcribedAt: null,
          transcriptionAttempts: currentAttempts,
          cached: false,
        }),
        status: 202,
      }
    }

    if (currentAttempts >= MAX_TRANSCRIPTION_ATTEMPTS) {
      return {
        output: new Output(
          false,
          [],
          [`Limite de ${MAX_TRANSCRIPTION_ATTEMPTS} transcrições atingido para este áudio.`],
          null,
        ),
        status: 409,
      }
    }

    const claimed = await this.repository.claimMessageTranscriptionPending(
      input.access.teamId,
      input.messageId,
      { regenerate, maxAttempts: MAX_TRANSCRIPTION_ATTEMPTS },
    )
    if (!claimed) {
      const latest = await this.repository.findMessageForTranscription(
        input.access.teamId,
        input.messageId,
      )
      const latestAttempts =
        latest?.transcriptionAttempts === 0 && latest?.transcriptionStatus === "completed"
          ? 1
          : (latest?.transcriptionAttempts ?? currentAttempts)
      if (latestAttempts >= MAX_TRANSCRIPTION_ATTEMPTS) {
        return {
          output: new Output(
            false,
            [],
            [`Limite de ${MAX_TRANSCRIPTION_ATTEMPTS} transcrições atingido para este áudio.`],
            null,
          ),
          status: 409,
        }
      }
      const isDone = !regenerate && latest?.transcriptionStatus === "completed" && Boolean(latest.transcription)
      return {
        output: new Output(true, [], [], {
          transcription: latest?.transcription ?? null,
          transcriptionStatus: latest?.transcriptionStatus ?? "pending",
          transcriptionError: latest?.transcriptionError ?? null,
          transcribedAt: latest?.transcribedAt ? latest.transcribedAt.toISOString() : null,
          transcriptionAttempts: latestAttempts,
          cached: isDone,
        }),
        status: isDone ? 200 : 202,
      }
    }

    const nextAttempt = currentAttempts + 1

    try {
      const payload: WhatsAppStudioAudioTranscriptionPayload = {
        teamId: input.access.teamId,
        conversationId: input.conversationId,
        messageId: input.messageId,
        requestedByProfileId: input.access.profileId,
        attempt: nextAttempt,
      }
      await this.publishTranscription(payload, {
        idempotencyKey: buildWhatsAppStudioAudioTranscriptionIdempotencyKey(payload),
      })
    } catch (error) {
      console.error("[TranscribeAudioMessageUseCase.enqueueOnDemand] publish failed", error)
      await this.repository.saveMessageTranscriptionResult(input.access.teamId, input.messageId, {
        status: "failed",
        error: "Não foi possível enfileirar a transcrição no momento.",
      })
      return {
        output: new Output(
          false,
          [],
          ["Não foi possível enfileirar a transcrição no momento."],
          null,
        ),
        status: 502,
      }
    }

    await this.broadcastEvent(input.access.teamId, {
      type: "message_changed",
    }).catch(() => undefined)

    return {
      output: new Output(true, [], [], {
        transcription: null,
        transcriptionStatus: "pending",
        transcriptionError: null,
        transcribedAt: null,
        transcriptionAttempts: currentAttempts + 1,
        cached: false,
      }),
      status: 202,
    }
  }

  async processQueued(payload: WhatsAppStudioAudioTranscriptionPayload): Promise<Output> {
    const message = await this.repository.findMessageForTranscription(
      payload.teamId,
      payload.messageId,
    )
    if (
      !message ||
      message.conversationId !== payload.conversationId ||
      message.deletedAt ||
      message.type !== "audio" ||
      !message.mediaUrl
    ) {
      return new Output(true, ["Mensagem elegível não encontrada; item encerrado"], [], {
        skipped: true,
      })
    }

    if (message.transcriptionStatus === "completed" && message.transcription) {
      return new Output(true, ["Transcrição já concluída anteriormente"], [], { cached: true })
    }

    const markedProcessing = await this.repository.markMessageTranscriptionProcessing(
      payload.teamId,
      payload.messageId,
    )
    if (!markedProcessing) {
      return new Output(true, ["Transcrição já em processamento ou concluída"], [], {
        skipped: true,
      })
    }

    await this.broadcastEvent(payload.teamId, {
      type: "message_changed",
    }).catch(() => undefined)

    const resolvedUrl = isArchivedMediaRef(message.mediaUrl)
      ? await this.resolveStoredMediaUrl(message.mediaUrl, {
          teamId: payload.teamId,
          conversationId: payload.conversationId,
        })
      : message.mediaUrl

    if (!resolvedUrl) {
      const errorMsg = "Não foi possível localizar o arquivo de áudio para transcrição."
      await this.repository.saveMessageTranscriptionResult(payload.teamId, payload.messageId, {
        status: "failed",
        error: errorMsg,
      })
      await this.broadcastEvent(payload.teamId, {
        type: "message_changed",
      }).catch(() => undefined)
      return new Output(true, [errorMsg], [], { failedPermanent: true })
    }

    const audioBuffer = await downloadAudioBuffer(resolvedUrl, this.fetchImpl)
    if (!audioBuffer) {
      const errorMsg = "Falha ao baixar o áudio para transcrição."
      await this.repository.saveMessageTranscriptionResult(payload.teamId, payload.messageId, {
        status: "failed",
        error: errorMsg,
      })
      await this.broadcastEvent(payload.teamId, {
        type: "message_changed",
      }).catch(() => undefined)
      return new Output(true, [errorMsg], [], { failedPermanent: true })
    }

    const result = await this.transcriptionProvider.transcribe({
      audioBuffer,
      fileName: message.mediaFileName || "audio.ogg",
      mimeType: message.mediaMimeType || "audio/ogg",
      language: "pt",
    })

    if (result.ok) {
      await this.repository.saveMessageTranscriptionResult(payload.teamId, payload.messageId, {
        status: "completed",
        transcription: result.text,
        error: null,
        transcribedAt: new Date(),
      })
      await this.broadcastEvent(payload.teamId, {
        type: "message_changed",
      }).catch(() => undefined)
      return new Output(true, ["Transcrição concluída"], [], { text: result.text })
    }

    await this.repository.saveMessageTranscriptionResult(payload.teamId, payload.messageId, {
      status: result.retryable ? "pending" : "failed",
      error: result.message,
    })
    await this.broadcastEvent(payload.teamId, {
      type: "message_changed",
    }).catch(() => undefined)

    if (result.retryable) {
      return new Output(false, [], [result.message], null)
    }

    return new Output(true, [result.message], [], { failedPermanent: true })
  }
}

export const transcribeAudioMessageUseCase = new TranscribeAudioMessageUseCase()
