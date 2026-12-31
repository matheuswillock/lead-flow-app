import { describe, expect, it } from "bun:test"
import type {
  IStudioMeetRepository,
  StudioMeetRecordingChunkRecord,
} from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { IAudioTranscriptionProvider } from "@/app/api/services/whatsappStudio/transcription/IAudioTranscriptionProvider"
import { Output } from "@/lib/output"
import { ProcessStudioMeetTranscriptionChunkUseCase } from "./ProcessStudioMeetTranscriptionChunkUseCase"

function makeChunk(
  overrides: Partial<StudioMeetRecordingChunkRecord> = {},
): StudioMeetRecordingChunkRecord {
  return {
    id: "chunk-1",
    roomId: "room-1",
    recordingSessionId: "sess-1",
    position: 1,
    videoStoragePath: "team-1/room-1/sess-1/chunk-0001.video.webm",
    videoSizeBytes: 1000,
    audioStoragePath: "team-1/room-1/sess-1/chunk-0001.audio.webm",
    audioSizeBytes: 500,
    mimeType: "audio/webm",
    durationSeconds: 180,
    transcription: null,
    transcriptionStatus: "pending",
    transcriptionError: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }
}

describe("ProcessStudioMeetTranscriptionChunkUseCase", () => {
  it("propaga falha permanente (retryable=false) para a sala para liberar retry na UI", async () => {
    const chunkUpdates: Array<{ id: string; status: string; error?: string | null }> = []
    const roomUpdates: Array<{ roomId: string; status: string; error?: string | null }> = []

    const repository: Partial<IStudioMeetRepository> = {
      findRecordingChunkById: async () => makeChunk(),
      updateRecordingChunkTranscription: async (id, data) => {
        chunkUpdates.push({
          id,
          status: data.transcriptionStatus,
          error: data.transcriptionError,
        })
        return makeChunk({ transcriptionStatus: data.transcriptionStatus })
      },
      updateRoomTranscription: async (roomId, data) => {
        roomUpdates.push({
          roomId,
          status: data.transcriptionStatus,
          error: data.transcriptionError,
        })
        return {} as never
      },
    }

    const provider: IAudioTranscriptionProvider = {
      transcribe: async () => ({
        ok: false,
        retryable: false,
        errorCode: "invalid_audio",
        message: "Formato de áudio não suportado.",
        latencyMs: 10,
      }),
    }

    const useCase = new ProcessStudioMeetTranscriptionChunkUseCase(
      repository as IStudioMeetRepository,
      provider,
      { execute: async () => new Output(true, [], [], null) },
      async () => ({ success: true, signedUrl: "https://storage.local/signed" }),
      async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }),
    )

    const output = await useCase.execute({
      roomId: "room-1",
      teamId: "team-1",
      roomCode: "cs-1234",
      chunkId: "chunk-1",
      recordingSessionId: "sess-1",
      position: 1,
      totalChunks: 2,
      storagePath: "team-1/room-1/sess-1/chunk-0001.audio.webm",
      mimeType: "audio/webm",
    })

    expect(output.isValid).toBe(false)
    expect(chunkUpdates.at(-1)).toEqual({
      id: "chunk-1",
      status: "failed",
      error: "Formato de áudio não suportado.",
    })
    expect(roomUpdates).toEqual([
      {
        roomId: "room-1",
        status: "failed",
        error: "Formato de áudio não suportado.",
      },
    ])
  })

  it("não marca a sala como failed quando a falha do provider é retryable=true", async () => {
    const roomUpdates: unknown[] = []

    const repository: Partial<IStudioMeetRepository> = {
      findRecordingChunkById: async () => makeChunk(),
      updateRecordingChunkTranscription: async () => makeChunk({ transcriptionStatus: "pending" }),
      updateRoomTranscription: async (_roomId, data) => {
        roomUpdates.push(data)
        return {} as never
      },
    }

    const provider: IAudioTranscriptionProvider = {
      transcribe: async () => ({
        ok: false,
        retryable: true,
        errorCode: "timeout",
        message: "Timeout temporário",
        latencyMs: 10,
      }),
    }

    const useCase = new ProcessStudioMeetTranscriptionChunkUseCase(
      repository as IStudioMeetRepository,
      provider,
      { execute: async () => new Output(true, [], [], null) },
      async () => ({ success: true, signedUrl: "https://storage.local/signed" }),
      async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }),
    )

    const output = await useCase.execute({
      roomId: "room-1",
      teamId: "team-1",
      roomCode: "cs-1234",
      chunkId: "chunk-1",
      recordingSessionId: "sess-1",
      position: 1,
      totalChunks: 2,
      storagePath: "team-1/room-1/sess-1/chunk-0001.audio.webm",
      mimeType: "audio/webm",
    })

    expect(output.isValid).toBe(false)
    expect(roomUpdates).toHaveLength(0)
  })
})
