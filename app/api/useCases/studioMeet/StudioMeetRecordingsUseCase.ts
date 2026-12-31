import type { IStudioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import { Output } from "@/lib/output"
import {
  publishStudioMeetTranscriptionChunk,
  type StudioMeetTranscriptionQueueEnvelope,
} from "@/lib/queues/studio-meet-audio-transcription"
import {
  clampRecordingRetentionDays,
  STUDIO_MEET_DEFAULT_RETENTION_DAYS,
} from "@/lib/studio-meet/recording-config"
import { STORAGE_BUCKETS, SupabaseStorageService } from "@/lib/supabase/storage"

export interface StudioMeetStoragePort {
  createSignedUploadUrl: (
    path: string,
  ) => Promise<{ success: boolean; signedUrl?: string; token?: string; path?: string; error?: string }>
  createSignedReadUrl: (
    path: string,
    expiresInSeconds?: number,
  ) => Promise<{ success: boolean; signedUrl?: string; error?: string }>
  deleteFile: (path: string) => Promise<{ success: boolean; error?: string }>
}

const defaultStoragePort: StudioMeetStoragePort = {
  createSignedUploadUrl: (path) =>
    SupabaseStorageService.createSignedUploadUrl(path, STORAGE_BUCKETS.STUDIO_MEET_RECORDINGS),
  createSignedReadUrl: (path, expiresInSeconds = 3600) =>
    SupabaseStorageService.createSignedUrl(
      path,
      STORAGE_BUCKETS.STUDIO_MEET_RECORDINGS,
      expiresInSeconds,
    ),
  deleteFile: (path) =>
    SupabaseStorageService.deleteFile(path, STORAGE_BUCKETS.STUDIO_MEET_RECORDINGS),
}

export class StudioMeetRecordingsUseCase {
  constructor(
    private readonly repository: IStudioMeetRepository,
    private readonly storage: StudioMeetStoragePort = defaultStoragePort,
    private readonly publishChunk: (
      envelope: StudioMeetTranscriptionQueueEnvelope,
    ) => Promise<{ messageId: string | null }> = publishStudioMeetTranscriptionChunk,
  ) {}

  private async ensureTeamMemberOrOrganizer(
    teamId: string,
    code: string,
    actorProfileId: string,
  ): Promise<{ room: NonNullable<Awaited<ReturnType<IStudioMeetRepository["findRoomByCode"]>>> } | { error: Output }> {
    const room = await this.repository.findRoomByCode(code)
    if (!room || room.teamId !== teamId) {
      return { error: new Output(false, [], ["Sala não encontrada."], null) }
    }

    const hasAccess =
      room.organizerProfileId === actorProfileId ||
      (await this.repository.isProfileMemberOrMasterOfTeam(teamId, actorProfileId))

    if (!hasAccess) {
      return { error: new Output(false, [], ["Sem permissão para acessar gravações desta sala."], null) }
    }

    return { room }
  }

  async issueChunkUploadUrls(input: {
    teamId: string
    code: string
    actorProfileId: string
    recordingSessionId: string
    position: number
    mimeType?: string
  }): Promise<Output> {
    const check = await this.ensureTeamMemberOrOrganizer(
      input.teamId,
      input.code,
      input.actorProfileId,
    )
    if ("error" in check) return check.error

    const sessionId = input.recordingSessionId.trim()
    if (!sessionId || !Number.isInteger(input.position) || input.position < 0) {
      return new Output(false, [], ["Sessão ou posição do chunk inválida."], null)
    }

    const isMp4 = input.mimeType?.includes("mp4") ?? false
    const videoExt = isMp4 ? "mp4" : "webm"
    const audioExt = isMp4 ? "m4a" : "webm"
    const basePath = `${check.room.teamId}/${check.room.id}/${sessionId}/chunk-${String(input.position).padStart(4, "0")}`
    const videoStoragePath = `${basePath}.video.${videoExt}`
    const audioStoragePath = `${basePath}.audio.${audioExt}`

    const [videoUpload, audioUpload] = await Promise.all([
      this.storage.createSignedUploadUrl(videoStoragePath),
      this.storage.createSignedUploadUrl(audioStoragePath),
    ])

    if (!videoUpload.success || !videoUpload.signedUrl || !audioUpload.success || !audioUpload.signedUrl) {
      return new Output(
        false,
        [],
        [videoUpload.error || audioUpload.error || "Falha ao gerar URLs de upload."],
        null,
      )
    }

    return new Output(true, [], [], {
      position: input.position,
      recordingSessionId: sessionId,
      video: {
        signedUrl: videoUpload.signedUrl,
        storagePath: videoStoragePath,
      },
      audio: {
        signedUrl: audioUpload.signedUrl,
        storagePath: audioStoragePath,
      },
    })
  }

  async registerChunk(input: {
    teamId: string
    code: string
    actorProfileId: string
    recordingSessionId: string
    position: number
    videoStoragePath?: string | null
    videoSizeBytes?: number | null
    audioStoragePath: string
    audioSizeBytes: number
    mimeType: string
    durationSeconds?: number | null
  }): Promise<Output> {
    const check = await this.ensureTeamMemberOrOrganizer(
      input.teamId,
      input.code,
      input.actorProfileId,
    )
    if ("error" in check) return check.error

    if (!input.recordingSessionId.trim() || !Number.isInteger(input.position) || input.position < 0) {
      return new Output(false, [], ["Dados do chunk inválidos."], null)
    }

    const chunk = await this.repository.upsertRecordingChunk?.({
      roomId: check.room.id,
      recordingSessionId: input.recordingSessionId.trim(),
      position: input.position,
      videoStoragePath: input.videoStoragePath ?? null,
      videoSizeBytes: input.videoSizeBytes ?? null,
      audioStoragePath: input.audioStoragePath,
      audioSizeBytes: input.audioSizeBytes,
      mimeType: input.mimeType || "audio/webm",
      durationSeconds: input.durationSeconds ?? null,
    })

    return new Output(true, [], [], { chunk })
  }

  async finalizeRecording(input: {
    teamId: string
    code: string
    actorProfileId: string
    recordingSessionId: string
    totalChunks: number
  }): Promise<Output> {
    const check = await this.ensureTeamMemberOrOrganizer(
      input.teamId,
      input.code,
      input.actorProfileId,
    )
    if ("error" in check) return check.error

    return this.finalizeAndEnqueueRoom(check.room.id, input.recordingSessionId, input.totalChunks)
  }

  async finalizeRoomIfPendingChunks(roomId: string): Promise<Output> {
    const room = await this.repository.findRoomById?.(roomId)
    if (!room) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }
    if (room.transcriptionStatus === "completed" || room.transcriptionStatus === "processing") {
      return new Output(true, [], [], { skipped: true, reason: "already_in_progress_or_done" })
    }

    const chunks = (await this.repository.listRecordingChunks?.(room.id)) ?? []
    if (chunks.length === 0) {
      return new Output(true, [], [], { skipped: true, reason: "no_chunks" })
    }

    const sessionId = room.recordingSessionId || chunks[0].recordingSessionId
    const sessionChunks = chunks.filter((c) => c.recordingSessionId === sessionId)
    const maxPosition = sessionChunks.reduce((max, c) => Math.max(max, c.position), -1)
    const totalChunks = room.totalRecordingChunks ?? maxPosition + 1

    return this.finalizeAndEnqueueRoom(room.id, sessionId, totalChunks)
  }

  private async finalizeAndEnqueueRoom(
    roomId: string,
    recordingSessionId: string,
    totalChunksInput: number,
  ): Promise<Output> {
    const room = await this.repository.findRoomById?.(roomId)
    if (!room) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }

    const sessionId = recordingSessionId.trim()
    const chunks = (await this.repository.listRecordingChunks?.(room.id, sessionId)) ?? []
    if (chunks.length === 0) {
      return new Output(false, [], ["Nenhum chunk de gravação encontrado para finalizar."], null)
    }

    const totalChunks = Math.max(totalChunksInput, chunks.length)
    const config = await this.repository.getBackofficeConfig()
    const retentionDays = clampRecordingRetentionDays(
      config?.recordingRetentionDays ?? STUDIO_MEET_DEFAULT_RETENTION_DAYS,
    )
    const recordingExpiresAt = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000)

    const updatedRoom = await this.repository.markRoomRecordingFinalized?.(room.id, {
      recordingSessionId: sessionId,
      totalRecordingChunks: totalChunks,
      recordingStatus: "uploaded",
      recordingExpiresAt,
      transcriptionStatus: "pending",
    })

    let enqueuedCount = 0
    for (const chunk of chunks) {
      if (chunk.transcriptionStatus === "completed") continue
      await this.publishChunk({
        roomId: room.id,
        teamId: room.teamId,
        roomCode: room.code,
        chunkId: chunk.id,
        recordingSessionId: sessionId,
        position: chunk.position,
        totalChunks,
        storagePath: chunk.audioStoragePath,
        mimeType: chunk.mimeType,
      })
      enqueuedCount += 1
    }

    return new Output(true, ["Gravação finalizada e enviada para fila de transcrição."], [], {
      room: updatedRoom,
      totalChunks,
      enqueuedCount,
      recordingExpiresAt: recordingExpiresAt.toISOString(),
    })
  }

  async getRoomRecordings(input: {
    teamId: string
    code: string
    actorProfileId: string
  }): Promise<Output> {
    const check = await this.ensureTeamMemberOrOrganizer(
      input.teamId,
      input.code,
      input.actorProfileId,
    )
    if ("error" in check) return check.error

    const room = check.room
    const config = await this.repository.getBackofficeConfig()
    const retentionDays = clampRecordingRetentionDays(
      config?.recordingRetentionDays ?? STUDIO_MEET_DEFAULT_RETENTION_DAYS,
    )
    const isExpired =
      room.recordingStatus === "expired" ||
      (room.recordingExpiresAt != null && room.recordingExpiresAt.getTime() <= Date.now())

    const chunks =
      (await this.repository.listRecordingChunks?.(room.id, room.recordingSessionId)) ?? []

    const mediaChunks = await Promise.all(
      chunks.map(async (chunk) => {
        let videoUrl: string | null = null
        if (!isExpired && chunk.videoStoragePath) {
          const signed = await this.storage.createSignedReadUrl(chunk.videoStoragePath, 3600)
          videoUrl = signed.success ? signed.signedUrl ?? null : null
        }

        return {
          id: chunk.id,
          position: chunk.position,
          durationSeconds: chunk.durationSeconds,
          videoSizeBytes: chunk.videoSizeBytes,
          transcriptionStatus: chunk.transcriptionStatus,
          transcription: chunk.transcription,
          videoUrl,
        }
      }),
    )

    return new Output(true, [], [], {
      roomId: room.id,
      roomCode: room.code,
      roomTitle: room.title,
      recordingStatus: isExpired && room.recordingStatus === "uploaded" ? "expired" : room.recordingStatus,
      recordingExpiresAt: room.recordingExpiresAt?.toISOString() ?? null,
      retentionDays,
      totalRecordingChunks: room.totalRecordingChunks,
      transcriptionStatus: room.transcriptionStatus,
      transcriptionError: room.transcriptionError,
      transcription: room.transcription,
      transcribedAt: room.transcribedAt?.toISOString() ?? null,
      chunks: mediaChunks,
    })
  }

  async retryFailedTranscription(input: {
    teamId: string
    code: string
    actorProfileId: string
  }): Promise<Output> {
    const check = await this.ensureTeamMemberOrOrganizer(
      input.teamId,
      input.code,
      input.actorProfileId,
    )
    if ("error" in check) return check.error

    const room = check.room
    const sessionId = room.recordingSessionId
    if (!sessionId) {
      return new Output(false, [], ["Nenhuma gravação encontrada para reprocessar."], null)
    }

    const chunks = (await this.repository.listRecordingChunks?.(room.id, sessionId)) ?? []
    const pendingOrFailed = chunks.filter((c) => c.transcriptionStatus !== "completed")
    if (pendingOrFailed.length === 0) {
      return new Output(true, ["Todos os trechos já estão transcritos."], [], { requeuedCount: 0 })
    }

    const totalChunks = room.totalRecordingChunks ?? chunks.length
    await this.repository.updateRoomTranscription?.(room.id, {
      transcriptionStatus: "pending",
      transcriptionError: null,
    })

    for (const chunk of pendingOrFailed) {
      await this.repository.updateRecordingChunkTranscription?.(chunk.id, {
        transcriptionStatus: "pending",
        transcriptionError: null,
      })
      await this.publishChunk({
        roomId: room.id,
        teamId: room.teamId,
        roomCode: room.code,
        chunkId: chunk.id,
        recordingSessionId: sessionId,
        position: chunk.position,
        totalChunks,
        storagePath: chunk.audioStoragePath,
        mimeType: chunk.mimeType,
      })
    }

    return new Output(true, ["Transcrição reenviada para a fila."], [], {
      requeuedCount: pendingOrFailed.length,
    })
  }

  async cleanupExpiredRecordings(now: Date = new Date()): Promise<Output> {
    const expiredRooms = (await this.repository.findRoomsWithExpiredRecordings?.(now)) ?? []
    let cleanedRooms = 0
    let deletedFiles = 0

    for (const room of expiredRooms) {
      const chunks = (await this.repository.listRecordingChunks?.(room.id)) ?? []
      for (const chunk of chunks) {
        if (chunk.videoStoragePath) {
          const res = await this.storage.deleteFile(chunk.videoStoragePath)
          if (res.success) deletedFiles += 1
        }
        if (chunk.audioStoragePath) {
          const res = await this.storage.deleteFile(chunk.audioStoragePath)
          if (res.success) deletedFiles += 1
        }
      }
      await this.repository.markRoomRecordingsExpired?.(room.id)
      cleanedRooms += 1
    }

    return new Output(true, [], [], { cleanedRooms, deletedFiles })
  }
}
