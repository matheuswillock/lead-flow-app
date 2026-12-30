export type StudioMeetParticipantRole = "organizer" | "co_organizer" | "guest"

export interface LiveKitParticipantSummary {
  identity: string
  name: string
  metadata: string | null
}

export interface LiveKitWebhookEventPayload {
  eventId?: string | null
  event: string
  roomName: string | null
  participantIdentity: string | null
  participantName: string | null
}

export interface ILiveKitRoomProvider {
  getServerUrl(): Promise<string | null>
  ensureRoom(input: {
    roomName: string
    maxParticipants: number
    emptyTimeoutSeconds: number
  }): Promise<void>
  listParticipants(roomName: string): Promise<LiveKitParticipantSummary[]>
  createParticipantToken(input: {
    roomName: string
    identity: string
    name: string
    role: StudioMeetParticipantRole
    avatarUrl?: string | null
    canShareScreen: boolean
    ttlSeconds?: number
  }): Promise<string>
  muteParticipantTrack(input: {
    roomName: string
    identity: string
    trackSid: string
    muted: boolean
  }): Promise<void>
  removeParticipant(input: { roomName: string; identity: string }): Promise<void>
  deleteRoom(roomName: string): Promise<void>
  verifyWebhook(rawBody: string, authHeader: string | null): Promise<LiveKitWebhookEventPayload | null>
}
