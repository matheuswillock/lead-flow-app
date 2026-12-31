import { prisma } from "@/app/api/infra/data/prisma"
import type {
  StudioMeetModerationAction,
  StudioMeetRecordingStatus,
  StudioMeetRoomStatus,
  StudioMeetTranscriptionStatus,
} from "@prisma/client"
import type {
  BackofficeStudioMeetConfigRecord,
  IStudioMeetRepository,
  StudioMeetMonitoringSummary,
  StudioMeetQualitySampleInput,
  StudioMeetRecordingChunkRecord,
  StudioMeetRoomRecord,
} from "./IStudioMeetRepository"

const ROOM_SELECT = {
  id: true,
  teamId: true,
  leadId: true,
  organizerProfileId: true,
  code: true,
  title: true,
  status: true,
  startsAt: true,
  endsAt: true,
  durationMinutes: true,
  extendedMinutes: true,
  maxParticipants: true,
  endedAt: true,
  recordingSessionId: true,
  totalRecordingChunks: true,
  recordingStatus: true,
  recordingExpiresAt: true,
  transcription: true,
  transcriptionStatus: true,
  transcriptionError: true,
  transcribedAt: true,
  createdAt: true,
  updatedAt: true,
  lead: { select: { id: true, name: true } },
  organizer: { select: { id: true, fullName: true, email: true } },
} as const

const BACKOFFICE_CONFIG_SELECT = {
  livekitUrl: true,
  apiKey: true,
  apiSecret: true,
  recordingChunkDurationMinutes: true,
  recordingRetentionDays: true,
  recordingQualityPreset: true,
  updatedAt: true,
} as const

const CHUNK_SELECT = {
  id: true,
  roomId: true,
  recordingSessionId: true,
  position: true,
  videoStoragePath: true,
  videoSizeBytes: true,
  audioStoragePath: true,
  audioSizeBytes: true,
  mimeType: true,
  durationSeconds: true,
  transcription: true,
  transcriptionStatus: true,
  transcriptionError: true,
  createdAt: true,
  updatedAt: true,
} as const

export class StudioMeetRepository implements IStudioMeetRepository {
  async getBackofficeConfig(): Promise<BackofficeStudioMeetConfigRecord | null> {
    const row = await prisma.backofficeStudioMeetConfig.findUnique({
      where: { key: "default" },
      select: BACKOFFICE_CONFIG_SELECT,
    })
    return row ?? null
  }

  async upsertBackofficeConfig(input: {
    livekitUrl?: string | null
    apiKey?: string | null
    apiSecret?: string | null
    recordingChunkDurationMinutes?: number
    recordingRetentionDays?: number
    recordingQualityPreset?: string
    updatedByProfileId: string
  }): Promise<BackofficeStudioMeetConfigRecord> {
    const optionalFields = {
      ...(input.livekitUrl !== undefined ? { livekitUrl: input.livekitUrl } : {}),
      ...(input.apiKey !== undefined ? { apiKey: input.apiKey } : {}),
      ...(input.apiSecret !== undefined ? { apiSecret: input.apiSecret } : {}),
      ...(input.recordingChunkDurationMinutes !== undefined
        ? { recordingChunkDurationMinutes: input.recordingChunkDurationMinutes }
        : {}),
      ...(input.recordingRetentionDays !== undefined
        ? { recordingRetentionDays: input.recordingRetentionDays }
        : {}),
      ...(input.recordingQualityPreset !== undefined
        ? { recordingQualityPreset: input.recordingQualityPreset }
        : {}),
    }
    return prisma.backofficeStudioMeetConfig.upsert({
      where: { key: "default" },
      create: {
        key: "default",
        updatedByProfileId: input.updatedByProfileId,
        ...optionalFields,
      },
      update: {
        updatedByProfileId: input.updatedByProfileId,
        ...optionalFields,
      },
      select: BACKOFFICE_CONFIG_SELECT,
    })
  }

  async createRoom(input: {
    teamId: string
    leadId?: string | null
    organizerProfileId: string
    code: string
    title: string
    startsAt: Date
    endsAt: Date
    durationMinutes: number
    maxParticipants: number
  }): Promise<StudioMeetRoomRecord> {
    return prisma.studioMeetRoom.create({
      data: {
        teamId: input.teamId,
        leadId: input.leadId ?? null,
        organizerProfileId: input.organizerProfileId,
        code: input.code,
        title: input.title,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        durationMinutes: input.durationMinutes,
        maxParticipants: input.maxParticipants,
      },
      select: ROOM_SELECT,
    })
  }

  async listRoomsByTeam(teamId: string): Promise<StudioMeetRoomRecord[]> {
    return prisma.studioMeetRoom.findMany({
      where: { teamId },
      orderBy: [{ startsAt: "desc" }],
      take: 50,
      select: ROOM_SELECT,
    })
  }

  async findRoomByCode(code: string): Promise<StudioMeetRoomRecord | null> {
    return prisma.studioMeetRoom.findUnique({
      where: { code },
      select: ROOM_SELECT,
    })
  }

  async updateRoomStatus(
    roomId: string,
    status: StudioMeetRoomStatus,
    endedAt?: Date | null,
  ): Promise<StudioMeetRoomRecord | null> {
    return prisma.studioMeetRoom.update({
      where: { id: roomId },
      data: {
        status,
        ...(endedAt !== undefined ? { endedAt } : {}),
      },
      select: ROOM_SELECT,
    })
  }

  async extendRoom(
    roomId: string,
    input: { endsAt: Date; extendedMinutes: number },
  ): Promise<StudioMeetRoomRecord | null> {
    return prisma.studioMeetRoom.update({
      where: { id: roomId },
      data: {
        endsAt: input.endsAt,
        extendedMinutes: input.extendedMinutes,
      },
      select: ROOM_SELECT,
    })
  }

  async findExpiredActiveRooms(now: Date): Promise<StudioMeetRoomRecord[]> {
    return prisma.studioMeetRoom.findMany({
      where: {
        status: { in: ["scheduled", "live"] },
        endsAt: { lte: now },
      },
      select: ROOM_SELECT,
      take: 100,
    })
  }

  async findNextScheduledMeetingForOrganizer(
    teamId: string,
    organizerProfileId: string,
    after: Date,
    excludeRoomId: string,
  ): Promise<{ id: string; title: string; startsAt: Date } | null> {
    const nextRoom = await prisma.studioMeetRoom.findFirst({
      where: {
        teamId,
        organizerProfileId,
        id: { not: excludeRoomId },
        status: { in: ["scheduled", "live"] },
        startsAt: { gt: after },
      },
      orderBy: { startsAt: "asc" },
      select: { id: true, title: true, startsAt: true },
    })
    if (nextRoom) return nextRoom

    const nextLead = await prisma.lead.findFirst({
      where: {
        teamId,
        closerId: organizerProfileId,
        deletedAt: null,
        meetingDate: { gt: after },
      },
      orderBy: { meetingDate: "asc" },
      select: { id: true, name: true, meetingTitle: true, meetingDate: true },
    })
    if (!nextLead?.meetingDate) return null
    return {
      id: nextLead.id,
      title: nextLead.meetingTitle?.trim() || `Reunião com ${nextLead.name}`,
      startsAt: nextLead.meetingDate,
    }
  }

  async isProfileMemberOrMasterOfTeam(teamId: string, profileId: string): Promise<boolean> {
    const team = await prisma.team.findFirst({
      where: {
        id: teamId,
        deletedAt: null,
        OR: [
          { masterId: profileId },
          { members: { some: { profileId } } },
        ],
      },
      select: { id: true },
    })
    return Boolean(team)
  }

  async getProfileAvatarUrl(profileId: string): Promise<string | null> {
    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: { profileIconUrl: true },
    })
    return profile?.profileIconUrl ?? null
  }

  async hasProcessedGuestJoinWebhookEvent(roomCode: string, eventId: string): Promise<boolean> {
    const existing = await prisma.notification.findFirst({
      where: {
        type: "MEETING_REMINDER",
        AND: [
          { metadata: { path: ["roomCode"], equals: roomCode } },
          { metadata: { path: ["livekitEventId"], equals: eventId } },
        ],
      },
      select: { id: true },
    })
    return Boolean(existing)
  }

  async createModerationLog(input: {
    roomId: string
    actorProfileId: string
    targetIdentity: string
    action: StudioMeetModerationAction
  }): Promise<void> {
    await prisma.studioMeetModerationLog.create({
      data: {
        roomId: input.roomId,
        actorProfileId: input.actorProfileId,
        targetIdentity: input.targetIdentity,
        action: input.action,
      },
    })
  }

  async insertQualitySamples(samples: StudioMeetQualitySampleInput[]): Promise<void> {
    if (samples.length === 0) return
    await prisma.studioMeetQualitySample.createMany({
      data: samples.map((sample) => ({
        roomId: sample.roomId,
        participantIdentity: sample.participantIdentity,
        resolutionHeight: sample.resolutionHeight ?? null,
        fps: sample.fps ?? null,
        bitrateKbps: sample.bitrateKbps ?? null,
        packetLossPercent: sample.packetLossPercent ?? null,
        rttMs: sample.rttMs ?? null,
        qualityLimitationReason: sample.qualityLimitationReason ?? null,
      })),
    })
  }

  async getMonitoringSummary(now: Date = new Date()): Promise<StudioMeetMonitoringSummary> {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

    const [liveRooms, scheduledRooms, recentEndedRooms, endedDurationAgg, agg, recentSamples] = await Promise.all([
      prisma.studioMeetRoom.findMany({
        where: { status: "live" },
        orderBy: { startsAt: "asc" },
        take: 30,
        select: ROOM_SELECT,
      }),
      prisma.studioMeetRoom.findMany({
        where: { status: "scheduled", endsAt: { gt: now } },
        orderBy: { startsAt: "asc" },
        take: 30,
        select: ROOM_SELECT,
      }),
      prisma.studioMeetRoom.findMany({
        where: { status: "ended", endedAt: { gte: thirtyDaysAgo } },
        orderBy: { endedAt: "desc" },
        take: 30,
        select: ROOM_SELECT,
      }),
      prisma.studioMeetRoom.aggregate({
        where: { status: "ended", endedAt: { gte: thirtyDaysAgo } },
        _sum: { durationMinutes: true, extendedMinutes: true },
      }),
      prisma.studioMeetQualitySample.aggregate({
        where: { createdAt: { gte: thirtyDaysAgo } },
        _avg: { packetLossPercent: true, rttMs: true },
      }),
      prisma.studioMeetQualitySample.findMany({
        orderBy: { createdAt: "desc" },
        take: 40,
        select: {
          id: true,
          roomId: true,
          participantIdentity: true,
          resolutionHeight: true,
          fps: true,
          bitrateKbps: true,
          packetLossPercent: true,
          rttMs: true,
          qualityLimitationReason: true,
          createdAt: true,
          room: { select: { title: true } },
        },
      }),
    ])

    const totalMinutesLast30Days =
      (endedDurationAgg._sum.durationMinutes ?? 0) + (endedDurationAgg._sum.extendedMinutes ?? 0)

    return {
      liveRooms,
      scheduledRooms,
      recentEndedRooms,
      totalMinutesLast30Days,
      averagePacketLossPercent: agg._avg.packetLossPercent ?? null,
      averageRttMs: agg._avg.rttMs ?? null,
      recentQualitySamples: recentSamples.map((sample) => ({
        id: sample.id,
        roomId: sample.roomId,
        roomTitle: sample.room.title,
        participantIdentity: sample.participantIdentity,
        resolutionHeight: sample.resolutionHeight,
        fps: sample.fps,
        bitrateKbps: sample.bitrateKbps,
        packetLossPercent: sample.packetLossPercent,
        rttMs: sample.rttMs,
        qualityLimitationReason: sample.qualityLimitationReason,
        createdAt: sample.createdAt,
      })),
    }
  }

  async findRoomById(roomId: string): Promise<StudioMeetRoomRecord | null> {
    return prisma.studioMeetRoom.findUnique({
      where: { id: roomId },
      select: ROOM_SELECT,
    })
  }

  async upsertRecordingChunk(input: {
    roomId: string
    recordingSessionId: string
    position: number
    videoStoragePath?: string | null
    videoSizeBytes?: number | null
    audioStoragePath: string
    audioSizeBytes: number
    mimeType: string
    durationSeconds?: number | null
  }): Promise<StudioMeetRecordingChunkRecord> {
    return prisma.studioMeetRecordingChunk.upsert({
      where: {
        roomId_recordingSessionId_position: {
          roomId: input.roomId,
          recordingSessionId: input.recordingSessionId,
          position: input.position,
        },
      },
      create: {
        roomId: input.roomId,
        recordingSessionId: input.recordingSessionId,
        position: input.position,
        videoStoragePath: input.videoStoragePath ?? null,
        videoSizeBytes: input.videoSizeBytes ?? null,
        audioStoragePath: input.audioStoragePath,
        audioSizeBytes: input.audioSizeBytes,
        mimeType: input.mimeType,
        durationSeconds: input.durationSeconds ?? null,
      },
      update: {
        videoStoragePath: input.videoStoragePath ?? undefined,
        videoSizeBytes: input.videoSizeBytes ?? undefined,
        audioStoragePath: input.audioStoragePath,
        audioSizeBytes: input.audioSizeBytes,
        mimeType: input.mimeType,
        durationSeconds: input.durationSeconds ?? undefined,
      },
      select: CHUNK_SELECT,
    })
  }

  async listRecordingChunks(
    roomId: string,
    recordingSessionId?: string | null,
  ): Promise<StudioMeetRecordingChunkRecord[]> {
    return prisma.studioMeetRecordingChunk.findMany({
      where: {
        roomId,
        ...(recordingSessionId ? { recordingSessionId } : {}),
      },
      orderBy: [{ position: "asc" }],
      select: CHUNK_SELECT,
    })
  }

  async findRecordingChunkById(chunkId: string): Promise<StudioMeetRecordingChunkRecord | null> {
    return prisma.studioMeetRecordingChunk.findUnique({
      where: { id: chunkId },
      select: CHUNK_SELECT,
    })
  }

  async markRoomRecordingFinalized(
    roomId: string,
    input: {
      recordingSessionId: string
      totalRecordingChunks: number
      recordingStatus: StudioMeetRecordingStatus
      recordingExpiresAt: Date
      transcriptionStatus: StudioMeetTranscriptionStatus
    },
  ): Promise<StudioMeetRoomRecord | null> {
    return prisma.studioMeetRoom.update({
      where: { id: roomId },
      data: {
        recordingSessionId: input.recordingSessionId,
        totalRecordingChunks: input.totalRecordingChunks,
        recordingStatus: input.recordingStatus,
        recordingExpiresAt: input.recordingExpiresAt,
        transcriptionStatus: input.transcriptionStatus,
      },
      select: ROOM_SELECT,
    })
  }

  async updateRecordingChunkTranscription(
    chunkId: string,
    input: {
      transcriptionStatus: StudioMeetTranscriptionStatus
      transcription?: string | null
      transcriptionError?: string | null
    },
  ): Promise<StudioMeetRecordingChunkRecord | null> {
    return prisma.studioMeetRecordingChunk.update({
      where: { id: chunkId },
      data: {
        transcriptionStatus: input.transcriptionStatus,
        ...(input.transcription !== undefined ? { transcription: input.transcription } : {}),
        ...(input.transcriptionError !== undefined
          ? { transcriptionError: input.transcriptionError }
          : {}),
      },
      select: CHUNK_SELECT,
    })
  }

  async updateRoomTranscription(
    roomId: string,
    input: {
      transcriptionStatus: StudioMeetTranscriptionStatus
      transcription?: string | null
      transcriptionError?: string | null
      transcribedAt?: Date | null
    },
  ): Promise<StudioMeetRoomRecord | null> {
    return prisma.studioMeetRoom.update({
      where: { id: roomId },
      data: {
        transcriptionStatus: input.transcriptionStatus,
        ...(input.transcription !== undefined ? { transcription: input.transcription } : {}),
        ...(input.transcriptionError !== undefined
          ? { transcriptionError: input.transcriptionError }
          : {}),
        ...(input.transcribedAt !== undefined ? { transcribedAt: input.transcribedAt } : {}),
      },
      select: ROOM_SELECT,
    })
  }

  async findRoomsWithExpiredRecordings(now: Date): Promise<StudioMeetRoomRecord[]> {
    return prisma.studioMeetRoom.findMany({
      where: {
        recordingStatus: "uploaded",
        recordingExpiresAt: { lte: now },
      },
      select: ROOM_SELECT,
      take: 100,
    })
  }

  async markRoomRecordingsExpired(roomId: string): Promise<void> {
    await prisma.studioMeetRoom.update({
      where: { id: roomId },
      data: { recordingStatus: "expired" },
    })
  }
}

export const studioMeetRepository = new StudioMeetRepository()
