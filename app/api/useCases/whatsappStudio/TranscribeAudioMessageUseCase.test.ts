import { describe, expect, it } from "bun:test"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { TranscribeAudioMessageUseCase } from "./TranscribeAudioMessageUseCase"

const featureAccessAllow = {
  hasTeamFeatureAccess: async () => true,
} as unknown as IFeatureAccessService

const baseAccess: TeamAccess = {
  teamId: "team-1",
  profileId: "user-1",
  supabaseId: "supa-1",
  email: "user@example.com",
  isMaster: true,
  teamMember: null,
} as unknown as TeamAccess

function createBaseRepository(overrides: Partial<IWhatsAppStudioRepository> = {}): IWhatsAppStudioRepository {
  return {
    findConversationById: async () =>
      ({
        id: "conv-1",
        teamId: "team-1",
        sdrProfileId: null,
        closerProfileId: null,
        responsibleProfileId: null,
      }) as never,
    getBackofficeDapiConfig: async () => ({
      apiKey: null,
      baseUrl: "https://api.d-api.cloud",
      webhookSecret: null,
      webhookSecretPrevious: null,
      audioRecordingEnabled: false,
      audioRecordingTeamIds: [],
      audioTranscriptionEnabled: false,
      audioTranscriptionTeamIds: ["team-1"],
      audioTranscriptionUserIds: ["user-1"],
      whisperBaseUrl: "https://whisper.corretorstudio.com",
      whisperApiKey: "secret",
      whisperModel: "Systran/faster-whisper-small",
      whisperTimeoutMs: 45000,
      updatedAt: null,
    }),
    findMessageForTranscription: async () => ({
      id: "msg-1",
      conversationId: "conv-1",
      teamId: "team-1",
      type: "audio",
      mediaUrl: "https://cdn.example.com/audio.ogg",
      mediaMimeType: "audio/ogg",
      mediaFileName: "audio.ogg",
      deletedAt: null,
      transcription: null,
      transcriptionStatus: null,
      transcriptionError: null,
      transcribedAt: null,
    }),
    claimMessageTranscriptionPending: async () => true,
    markMessageTranscriptionProcessing: async () => true,
    saveMessageTranscriptionResult: async () => undefined,
    ...overrides,
  } as unknown as IWhatsAppStudioRepository
}

describe("TranscribeAudioMessageUseCase", () => {
  it("blocks users not in audioTranscriptionUserIds with 403", async () => {
    const useCase = new TranscribeAudioMessageUseCase(
      createBaseRepository(),
      featureAccessAllow,
      { transcribe: async () => ({ ok: true, text: "hi", latencyMs: 1 }) },
      async () => ({ messageId: "q-1" }),
      async () => null,
      async () => undefined,
    )

    const result = await useCase.enqueueOnDemand({
      access: { ...baseAccess, profileId: "other-user" } as TeamAccess,
      conversationId: "conv-1",
      messageId: "msg-1",
    })

    expect(result.status).toBe(403)
    expect(result.output.isValid).toBe(false)
  })

  it("returns cached transcription with 200 without enqueuing", async () => {
    let published = false
    const useCase = new TranscribeAudioMessageUseCase(
      createBaseRepository({
        findMessageForTranscription: async () => ({
          id: "msg-1",
          conversationId: "conv-1",
          teamId: "team-1",
          type: "audio",
          mediaUrl: "https://cdn.example.com/audio.ogg",
          mediaMimeType: "audio/ogg",
          mediaFileName: "audio.ogg",
          deletedAt: null,
          transcription: "Texto já salvo",
          transcriptionStatus: "completed",
          transcriptionError: null,
          transcribedAt: new Date("2026-12-23T10:00:00Z"),
          transcriptionAttempts: 1,
        }),
      }),
      featureAccessAllow,
      { transcribe: async () => ({ ok: true, text: "hi", latencyMs: 1 }) },
      async () => {
        published = true
        return { messageId: "q-1" }
      },
      async () => null,
      async () => undefined,
    )

    const result = await useCase.enqueueOnDemand({
      access: baseAccess,
      conversationId: "conv-1",
      messageId: "msg-1",
    })

    expect(result.status).toBe(200)
    expect(published).toBe(false)
    expect(result.output.result).toMatchObject({
      transcription: "Texto já salvo",
      transcriptionStatus: "completed",
      cached: true,
    })
  })

  it("enqueues pending transcription on-demand and returns 202", async () => {
    const published: { messageId: string | null } = { messageId: null }
    const useCase = new TranscribeAudioMessageUseCase(
      createBaseRepository(),
      featureAccessAllow,
      { transcribe: async () => ({ ok: true, text: "hi", latencyMs: 1 }) },
      async (payload) => {
        published.messageId = payload.messageId
        return { messageId: "q-1" }
      },
      async () => null,
      async () => undefined,
    )

    const result = await useCase.enqueueOnDemand({
      access: baseAccess,
      conversationId: "conv-1",
      messageId: "msg-1",
    })

    expect(result.status).toBe(202)
    expect(published.messageId).toBe("msg-1")
    expect(result.output.result).toMatchObject({
      transcriptionStatus: "pending",
      cached: false,
    })
  })

  it("processes queued audio and persists completed transcription", async () => {
    const saved: { status?: string; transcription?: string | null } = {}
    const useCase = new TranscribeAudioMessageUseCase(
      createBaseRepository({
        findMessageForTranscription: async () => ({
          id: "msg-1",
          conversationId: "conv-1",
          teamId: "team-1",
          type: "audio",
          mediaUrl: "https://cdn.example.com/audio.ogg",
          mediaMimeType: "audio/ogg",
          mediaFileName: "audio.ogg",
          deletedAt: null,
          transcription: null,
          transcriptionStatus: "pending",
          transcriptionError: null,
          transcribedAt: null,
          transcriptionAttempts: 1,
        }),
        saveMessageTranscriptionResult: async (_teamId, _messageId, data) => {
          saved.status = data.status
          saved.transcription = data.transcription
        },
      }),
      featureAccessAllow,
      {
        transcribe: async () => ({
          ok: true,
          text: "Bom dia, tudo certo?",
          latencyMs: 320,
        }),
      },
      async () => ({ messageId: "q-1" }),
      async () => null,
      async () => undefined,
      async () => new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 }),
    )

    const output = await useCase.processQueued({
      teamId: "team-1",
      conversationId: "conv-1",
      messageId: "msg-1",
      requestedByProfileId: "user-1",
    })

    expect(output.isValid).toBe(true)
    expect(saved.status).toBe("completed")
    expect(saved.transcription).toBe("Bom dia, tudo certo?")
  })

  it("keeps status pending on retryable provider failure so queue redelivery can reclaim it", async () => {
    const saved: { status?: string; error?: string | null } = {}
    const useCase = new TranscribeAudioMessageUseCase(
      createBaseRepository({
        findMessageForTranscription: async () => ({
          id: "msg-1",
          conversationId: "conv-1",
          teamId: "team-1",
          type: "audio",
          mediaUrl: "https://cdn.example.com/audio.ogg",
          mediaMimeType: "audio/ogg",
          mediaFileName: "audio.ogg",
          deletedAt: null,
          transcription: null,
          transcriptionStatus: "pending",
          transcriptionError: null,
          transcribedAt: null,
          transcriptionAttempts: 1,
        }),
        saveMessageTranscriptionResult: async (_teamId, _messageId, data) => {
          saved.status = data.status
          saved.error = data.error
        },
      }),
      featureAccessAllow,
      {
        transcribe: async () => ({
          ok: false,
          errorCode: "timeout",
          message: "Tempo limite excedido",
          retryable: true,
          latencyMs: 45000,
        }),
      },
      async () => ({ messageId: "q-1" }),
      async () => null,
      async () => undefined,
      async () => new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 }),
    )

    const output = await useCase.processQueued({
      teamId: "team-1",
      conversationId: "conv-1",
      messageId: "msg-1",
      requestedByProfileId: "user-1",
    })

    expect(output.isValid).toBe(false)
    expect(saved.status).toBe("pending")
    expect(saved.error).toBe("Tempo limite excedido")
  })

  it("allows regenerating a completed transcription when attempts are below 3 with a fresh idempotency key", async () => {
    const claimedCalls: Array<unknown> = []
    const publishedCalls: Array<{
      payload: unknown
      options?: { idempotencyKey?: string }
    }> = []
    const useCase = new TranscribeAudioMessageUseCase(
      createBaseRepository({
        findMessageForTranscription: async () => ({
          id: "msg-1",
          conversationId: "conv-1",
          teamId: "team-1",
          type: "audio",
          mediaUrl: "https://cdn.example.com/audio.ogg",
          mediaMimeType: "audio/ogg",
          mediaFileName: "audio.ogg",
          deletedAt: null,
          transcription: "no Outdoor Test.",
          transcriptionStatus: "completed",
          transcriptionError: null,
          transcribedAt: new Date("2026-12-29T16:00:00Z"),
          transcriptionAttempts: 1,
        }),
        claimMessageTranscriptionPending: async (_teamId, _messageId, options) => {
          claimedCalls.push(options)
          return true
        },
      }),
      featureAccessAllow,
      { transcribe: async () => ({ ok: true, text: "novo", latencyMs: 100 }) },
      async (payload, options) => {
        publishedCalls.push({ payload, options })
        return { messageId: "q-2" }
      },
      async () => null,
      async () => undefined,
    )

    const result = await useCase.enqueueOnDemand({
      access: baseAccess,
      conversationId: "conv-1",
      messageId: "msg-1",
      regenerate: true,
    })

    expect(result.status).toBe(202)
    expect(claimedCalls).toEqual([{ regenerate: true, maxAttempts: 3 }])
    expect(publishedCalls).toEqual([
      {
        payload: {
          teamId: "team-1",
          conversationId: "conv-1",
          messageId: "msg-1",
          requestedByProfileId: "user-1",
          attempt: 2,
        },
        options: { idempotencyKey: "team-1:msg-1:attempt:2" },
      },
    ])
    expect(result.output.result).toMatchObject({
      transcriptionStatus: "pending",
      transcriptionAttempts: 2,
      cached: false,
    })
  })

  it("blocks transcription regeneration after 3 total attempts with 409", async () => {
    const useCase = new TranscribeAudioMessageUseCase(
      createBaseRepository({
        findMessageForTranscription: async () => ({
          id: "msg-1",
          conversationId: "conv-1",
          teamId: "team-1",
          type: "audio",
          mediaUrl: "https://cdn.example.com/audio.ogg",
          mediaMimeType: "audio/ogg",
          mediaFileName: "audio.ogg",
          deletedAt: null,
          transcription: "texto antigo",
          transcriptionStatus: "completed",
          transcriptionError: null,
          transcribedAt: new Date("2026-12-29T16:00:00Z"),
          transcriptionAttempts: 3,
        }),
      }),
      featureAccessAllow,
      { transcribe: async () => ({ ok: true, text: "x", latencyMs: 10 }) },
      async () => ({ messageId: "q-3" }),
      async () => null,
      async () => undefined,
    )

    const result = await useCase.enqueueOnDemand({
      access: baseAccess,
      conversationId: "conv-1",
      messageId: "msg-1",
      regenerate: true,
    })

    expect(result.status).toBe(409)
    expect(result.output.isValid).toBe(false)
    expect(result.output.errorMessages[0]).toContain("3")
  })
})
