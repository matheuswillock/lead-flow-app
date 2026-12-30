import type { StudioMeetModerationAction, StudioMeetRoomStatus } from "@prisma/client"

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
  createdAt: Date
  updatedAt: Date
  lead: { id: string; name: string } | null
  organizer: { id: string; fullName: string | null; email: string }
}

export interface BackofficeStudioMeetConfigRecord {
  livekitUrl: string | null
  apiKey: string | null
  apiSecret: string | null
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
}
