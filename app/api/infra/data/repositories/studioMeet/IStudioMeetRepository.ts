import type {
  StudioMeetModerationAction,
  StudioMeetRecordingStatus,
  StudioMeetRoomStatus,
  StudioMeetTranscriptionStatus,
} from "@prisma/client"

export interface StudioMeetRoomRecord {
  id: string
  teamId: string
  leadId: string | null
  organizerProfileId: string
  code: string
  title: string
  status: StudioMeetRoomStatus
  startsAt: Date
  endsAt: Date
  durationMinutes: number
  extendedMinutes: number
  maxParticipants: number
  endedAt: Date | null
  recordingSessionId?: string | null
  totalRecordingChunks?: number | null
  recordingStatus?: StudioMeetRecordingStatus | null
  recordingExpiresAt?: Date | null
  transcription?: string | null
  transcriptionStatus?: StudioMeetTranscriptionStatus | null
  transcriptionError?: string | null
  transcribedAt?: Date | null
  createdAt: Date
  updatedAt: Date
  lead: { id: string; name: string } | null
  organizer: { id: string; fullName: string | null; email: string }
}

export interface StudioMeetRecordingChunkRecord {
  id: string
  roomId: string
  recordingSessionId: string
  position: number
  videoStoragePath: string | null
  videoSizeBytes: number | null
  audioStoragePath: string
  audioSizeBytes: number
  mimeType: string
  durationSeconds: number | null
  transcription: string | null
  transcriptionStatus: StudioMeetTranscriptionStatus
  transcriptionError: string | null
  createdAt: Date
  updatedAt: Date
}

export interface BackofficeStudioMeetConfigRecord {
  livekitUrl: string | null
  apiKey: string | null
  apiSecret: string | null
  recordingChunkDurationMinutes?: number
  recordingRetentionDays?: number
  recordingQualityPreset?: string
  updatedAt: Date | null
}

export interface StudioMeetQualitySampleInput {
  roomId: string
  participantIdentity: string
  resolutionHeight?: number | null
  fps?: number | null
  bitrateKbps?: number | null
  packetLossPercent?: number | null
  rttMs?: number | null
  qualityLimitationReason?: string | null
}

export interface StudioMeetMonitoringSummary {
  liveRooms: StudioMeetRoomRecord[]
  scheduledRooms: StudioMeetRoomRecord[]
  recentEndedRooms: StudioMeetRoomRecord[]
  totalMinutesLast30Days: number
  averagePacketLossPercent: number | null
  averageRttMs: number | null
  recentQualitySamples: Array<{
    id: string
    roomId: string
    roomTitle: string
    participantIdentity: string
    resolutionHeight: number | null
    fps: number | null
    bitrateKbps: number | null
    packetLossPercent: number | null
    rttMs: number | null
    qualityLimitationReason: string | null
    createdAt: Date
  }>
}

export interface IStudioMeetRepository {
  getBackofficeConfig(): Promise<BackofficeStudioMeetConfigRecord | null>
  upsertBackofficeConfig(input: {
    livekitUrl?: string | null
    apiKey?: string | null
    apiSecret?: string | null
    recordingChunkDurationMinutes?: number
    recordingRetentionDays?: number
    recordingQualityPreset?: string
    updatedByProfileId: string
  }): Promise<BackofficeStudioMeetConfigRecord>
  createRoom(input: {
    teamId: string
    leadId?: string | null
    organizerProfileId: string
    code: string
    title: string
    startsAt: Date
    endsAt: Date
    durationMinutes: number
    maxParticipants: number
  }): Promise<StudioMeetRoomRecord>
  listRoomsByTeam(teamId: string): Promise<StudioMeetRoomRecord[]>
  findRoomByCode(code: string): Promise<StudioMeetRoomRecord | null>
  updateRoomStatus(
    roomId: string,
    status: StudioMeetRoomStatus,
    endedAt?: Date | null,
  ): Promise<StudioMeetRoomRecord | null>
  extendRoom(
    roomId: string,
    input: { endsAt: Date; extendedMinutes: number },
  ): Promise<StudioMeetRoomRecord | null>
  findExpiredActiveRooms(now: Date): Promise<StudioMeetRoomRecord[]>
  findNextScheduledMeetingForOrganizer(
    teamId: string,
    organizerProfileId: string,
    after: Date,
    excludeRoomId: string,
  ): Promise<{ id: string; title: string; startsAt: Date } | null>
  isProfileMemberOrMasterOfTeam(teamId: string, profileId: string): Promise<boolean>
  getProfileAvatarUrl?(profileId: string): Promise<string | null>
  hasProcessedGuestJoinWebhookEvent?(roomCode: string, eventId: string): Promise<boolean>
  createModerationLog(input: {
    roomId: string
    actorProfileId: string
    targetIdentity: string
    action: StudioMeetModerationAction
  }): Promise<void>
  insertQualitySamples(samples: StudioMeetQualitySampleInput[]): Promise<void>
  getMonitoringSummary(now?: Date): Promise<StudioMeetMonitoringSummary>
  findRoomById?(roomId: string): Promise<StudioMeetRoomRecord | null>
  upsertRecordingChunk?(input: {
    roomId: string
    recordingSessionId: string
    position: number
    videoStoragePath?: string | null
    videoSizeBytes?: number | null
    audioStoragePath: string
    audioSizeBytes: number
    mimeType: string
    durationSeconds?: number | null
  }): Promise<StudioMeetRecordingChunkRecord>
  listRecordingChunks?(
    roomId: string,
    recordingSessionId?: string | null,
  ): Promise<StudioMeetRecordingChunkRecord[]>
  findRecordingChunkById?(chunkId: string): Promise<StudioMeetRecordingChunkRecord | null>
  markRoomRecordingFinalized?(
    roomId: string,
    input: {
      recordingSessionId: string
      totalRecordingChunks: number
      recordingStatus: StudioMeetRecordingStatus
      recordingExpiresAt: Date
      transcriptionStatus: StudioMeetTranscriptionStatus
    },
  ): Promise<StudioMeetRoomRecord | null>
  updateRecordingChunkTranscription?(
    chunkId: string,
    input: {
      transcriptionStatus: StudioMeetTranscriptionStatus
      transcription?: string | null
      transcriptionError?: string | null
    },
  ): Promise<StudioMeetRecordingChunkRecord | null>
  updateRoomTranscription?(
    roomId: string,
    input: {
      transcriptionStatus: StudioMeetTranscriptionStatus
      transcription?: string | null
      transcriptionError?: string | null
      transcribedAt?: Date | null
    },
  ): Promise<StudioMeetRoomRecord | null>
  findRoomsWithExpiredRecordings?(now: Date): Promise<StudioMeetRoomRecord[]>
  markRoomRecordingsExpired?(roomId: string): Promise<void>
}
