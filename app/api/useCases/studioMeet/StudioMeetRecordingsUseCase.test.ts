import { describe, expect, it } from "bun:test"
import type { IStudioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { StudioMeetTranscriptionQueueEnvelope } from "@/lib/queues/studio-meet-audio-transcription"
import { StudioMeetRecordingsUseCase } from "./StudioMeetRecordingsUseCase"

describe("StudioMeetRecordingsUseCase", () => {
  it("enfileira chunks com envelope contendo position e totalChunks e calcula expiração pelo Backoffice", async () => {
    const published: StudioMeetTranscriptionQueueEnvelope[] = []
    let finalizedExpiresAt: Date | null = null

    const repo = {
      findRoomByCode: async () => ({
        id: "room-1",
        teamId: "team-1",
        organizerProfileId: "profile-1",
        code: "cs-room",
      }),
      findRoomById: async () => ({
        id: "room-1",
        teamId: "team-1",
        code: "cs-room",
      }),
      isProfileMemberOrMasterOfTeam: async () => true,
      listRecordingChunks: async () => [
        {
          id: "chunk-0",
          roomId: "room-1",
          recordingSessionId: "sess-1",
          position: 0,
          audioStoragePath: "team-1/room-1/sess-1/chunk-0000.audio.webm",
          audioSizeBytes: 1000,
          mimeType: "audio/webm",
          transcriptionStatus: "pending",
        },
        {
          id: "chunk-1",
          roomId: "room-1",
          recordingSessionId: "sess-1",
          position: 1,
          audioStoragePath: "team-1/room-1/sess-1/chunk-0001.audio.webm",
          audioSizeBytes: 1200,
          mimeType: "audio/webm",
          transcriptionStatus: "pending",
        },
      ],
      getBackofficeConfig: async () => ({
        livekitUrl: "wss://lk.test",
        apiKey: "k",
        apiSecret: "s",
        recordingChunkDurationMinutes: 3,
        recordingRetentionDays: 15,
        recordingQualityPreset: "720p",
        updatedAt: null,
      }),
      markRoomRecordingFinalized: async (
        _roomId: string,
        input: { recordingExpiresAt: Date },
      ) => {
        finalizedExpiresAt = input.recordingExpiresAt
        return null
      },
    } as unknown as IStudioMeetRepository

    const useCase = new StudioMeetRecordingsUseCase(
      repo,
      {
        createSignedUploadUrl: async (path) => ({ success: true, signedUrl: `https://up/${path}` }),
        createSignedReadUrl: async (path) => ({ success: true, signedUrl: `https://read/${path}` }),
        deleteFile: async () => ({ success: true }),
      },
      async (envelope) => {
        published.push(envelope)
        return { messageId: `msg-${envelope.position}` }
      },
    )

    const output = await useCase.finalizeRecording({
      teamId: "team-1",
      code: "cs-room",
      actorProfileId: "profile-1",
      recordingSessionId: "sess-1",
      totalChunks: 2,
    })

    expect(output.isValid).toBe(true)
    expect(published).toHaveLength(2)
    expect(published[0].position).toBe(0)
    expect(published[0].totalChunks).toBe(2)
    expect(published[1].position).toBe(1)
    expect(published[1].totalChunks).toBe(2)
    expect(finalizedExpiresAt).not.toBeNull()
  })

  it("remove arquivos expirados no Storage mantendo metadados para transcrição", async () => {
    const deletedPaths: string[] = []
    let expiredRoomId = null as string | null

    const repo = {
      findRoomsWithExpiredRecordings: async () => [{ id: "room-expired" }],
      listRecordingChunks: async () => [
        {
          id: "c1",
          videoStoragePath: "t/r/s/chunk-0000.video.webm",
          audioStoragePath: "t/r/s/chunk-0000.audio.webm",
        },
      ],
      markRoomRecordingsExpired: async (roomId: string) => {
        expiredRoomId = roomId
      },
    } as unknown as IStudioMeetRepository

    const useCase = new StudioMeetRecordingsUseCase(repo, {
      createSignedUploadUrl: async () => ({ success: true }),
      createSignedReadUrl: async () => ({ success: true }),
      deleteFile: async (path) => {
        deletedPaths.push(path)
        return { success: true }
      },
    })

    const output = await useCase.cleanupExpiredRecordings(new Date())

    expect(output.isValid).toBe(true)
    expect(deletedPaths).toEqual([
      "t/r/s/chunk-0000.video.webm",
      "t/r/s/chunk-0000.audio.webm",
    ])
    expect(expiredRoomId).toBe("room-expired")
  })
})
