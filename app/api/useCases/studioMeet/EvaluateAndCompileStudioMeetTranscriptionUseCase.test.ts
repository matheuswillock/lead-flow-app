import { describe, expect, it } from "bun:test"
import type {
  IStudioMeetRepository,
  StudioMeetRecordingChunkRecord,
  StudioMeetRoomRecord,
} from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import { EvaluateAndCompileStudioMeetTranscriptionUseCase } from "./EvaluateAndCompileStudioMeetTranscriptionUseCase"

function makeRoom(overrides: Partial<StudioMeetRoomRecord> = {}): StudioMeetRoomRecord {
  return {
    id: "room-1",
    teamId: "team-1",
    leadId: "lead-1",
    organizerProfileId: "profile-1",
    code: "cs-1234",
    title: "Reunião de Apresentação",
    status: "ended",
    startsAt: new Date("2026-12-30T15:00:00Z"),
    endsAt: new Date("2026-12-30T15:30:00Z"),
    durationMinutes: 30,
    extendedMinutes: 0,
    maxParticipants: 15,
    endedAt: new Date("2026-12-30T15:30:00Z"),
    recordingSessionId: "sess-1",
    totalRecordingChunks: 3,
    recordingStatus: "uploaded",
    recordingExpiresAt: new Date("2027-01-29T15:30:00Z"),
    transcription: null,
    transcriptionStatus: "pending",
    transcriptionError: null,
    transcribedAt: null,
    createdAt: new Date("2026-12-30T14:50:00Z"),
    updatedAt: new Date("2026-12-30T15:30:00Z"),
    lead: { id: "lead-1", name: "Maria Lead" },
    organizer: { id: "profile-1", fullName: "Corretor", email: "c@test.com" },
    ...overrides,
  }
}

function makeChunk(
  position: number,
  status: StudioMeetRecordingChunkRecord["transcriptionStatus"],
  transcription: string | null = null,
): StudioMeetRecordingChunkRecord {
  return {
    id: `chunk-${position}`,
    roomId: "room-1",
    recordingSessionId: "sess-1",
    position,
    videoStoragePath: `team-1/room-1/sess-1/chunk-${position}.video.webm`,
    videoSizeBytes: 1000,
    audioStoragePath: `team-1/room-1/sess-1/chunk-${position}.audio.webm`,
    audioSizeBytes: 500,
    mimeType: "audio/webm",
    durationSeconds: 180,
    transcription,
    transcriptionStatus: status,
    transcriptionError: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
}

describe("EvaluateAndCompileStudioMeetTranscriptionUseCase", () => {
  it("não cria LeadActivity enquanto faltarem chunks para completar 100%", async () => {
    const leadActivities: unknown[] = []
    const roomUpdates: unknown[] = []

    const repo = {
      findRoomById: async () => makeRoom({ totalRecordingChunks: 3 }),
      listRecordingChunks: async () => [
        makeChunk(0, "completed", "Parte zero."),
        makeChunk(2, "completed", "Parte dois."),
        makeChunk(1, "processing", null),
      ],
      updateRoomTranscription: async (_roomId: string, data: unknown) => {
        roomUpdates.push(data)
        return makeRoom()
      },
    } as unknown as IStudioMeetRepository

    const useCase = new EvaluateAndCompileStudioMeetTranscriptionUseCase(repo, async (input) => {
      leadActivities.push(input)
      return null
    })

    const output = await useCase.execute({ roomId: "room-1", recordingSessionId: "sess-1" })

    expect(output.isValid).toBe(true)
    expect((output.result as { compiled: boolean; reason: string }).compiled).toBe(false)
    expect(leadActivities).toHaveLength(0)
    expect(roomUpdates).toHaveLength(0)
  })

  it("compila na ordem exata de position e cria LeadActivity quando 100% estão transcritos", async () => {
    const leadActivities: Array<{ leadId: string; sourceKey: string; body: string }> = []
    let savedRoomTranscription = null as string | null

    const repo = {
      findRoomById: async () => makeRoom({ totalRecordingChunks: 3 }),
      // Chunks retornados fora de ordem propositalmente
      listRecordingChunks: async () => [
        makeChunk(2, "completed", "Fechamento da proposta."),
        makeChunk(0, "completed", "Abertura da reunião."),
        makeChunk(1, "completed", "Apresentação dos planos."),
      ],
      updateRoomTranscription: async (
        _roomId: string,
        data: { transcription?: string | null },
      ) => {
        savedRoomTranscription = data.transcription ?? null
        return makeRoom()
      },
    } as unknown as IStudioMeetRepository

    const useCase = new EvaluateAndCompileStudioMeetTranscriptionUseCase(repo, async (input) => {
      leadActivities.push({
        leadId: input.leadId,
        sourceKey: input.sourceKey,
        body: input.body,
      })
      return null
    })

    const output = await useCase.execute({ roomId: "room-1", recordingSessionId: "sess-1" })

    expect(output.isValid).toBe(true)
    expect((output.result as { compiled: boolean }).compiled).toBe(true)
    expect(savedRoomTranscription).toBe(
      "Abertura da reunião.\n\nApresentação dos planos.\n\nFechamento da proposta.",
    )
    expect(leadActivities).toHaveLength(1)
    expect(leadActivities[0].sourceKey).toBe("studio-meet:room:room-1:transcription")
    expect(leadActivities[0].body).toContain("Abertura da reunião.")
    expect(leadActivities[0].body).toContain("Fechamento da proposta.")
  })
})
