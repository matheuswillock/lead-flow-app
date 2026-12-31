import { AccessToken, RoomServiceClient, WebhookReceiver } from "livekit-server-sdk"
import type { BackofficeStudioMeetConfigRecord } from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import { studioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/StudioMeetRepository"
import type {
  ILiveKitRoomProvider,
  LiveKitParticipantSummary,
  LiveKitWebhookEventPayload,
  StudioMeetParticipantRole,
} from "./ILiveKitRoomProvider"

export interface LiveKitResolvedCredentials {
  livekitUrl: string
  apiKey: string
  apiSecret: string
}

function toHttpUrl(livekitUrl: string): string {
  const trimmed = livekitUrl.trim().replace(/\/+$/, "")
  if (trimmed.startsWith("wss://")) return `https://${trimmed.slice(6)}`
  if (trimmed.startsWith("ws://")) return `http://${trimmed.slice(5)}`
  return trimmed
}

export class LiveKitNotConfiguredError extends Error {
  constructor() {
    super("LiveKit não configurado no Backoffice (URL, API Key ou API Secret ausentes).")
  }
}

export class LiveKitRoomService implements ILiveKitRoomProvider {
  constructor(
    private readonly readConfig: () => Promise<BackofficeStudioMeetConfigRecord | null> = () =>
      studioMeetRepository.getBackofficeConfig(),
  ) {}

  private async requireCredentials(): Promise<LiveKitResolvedCredentials> {
    const config = await this.readConfig()
    const livekitUrl = config?.livekitUrl?.trim() || null
    const apiKey = config?.apiKey?.trim() || null
    const apiSecret = config?.apiSecret?.trim() || null
    if (!livekitUrl || !apiKey || !apiSecret) {
      throw new LiveKitNotConfiguredError()
    }
    return { livekitUrl, apiKey, apiSecret }
  }

  async getServerUrl(): Promise<string | null> {
    const config = await this.readConfig()
    return config?.livekitUrl?.trim() || null
  }

  async ensureRoom(input: {
    roomName: string
    maxParticipants: number
    emptyTimeoutSeconds: number
  }): Promise<void> {
    const creds = await this.requireCredentials()
    const client = new RoomServiceClient(toHttpUrl(creds.livekitUrl), creds.apiKey, creds.apiSecret)
    await client.createRoom({
      name: input.roomName,
      maxParticipants: input.maxParticipants,
      emptyTimeout: input.emptyTimeoutSeconds,
    })
  }

  async listParticipants(roomName: string): Promise<LiveKitParticipantSummary[]> {
    const creds = await this.requireCredentials()
    const client = new RoomServiceClient(toHttpUrl(creds.livekitUrl), creds.apiKey, creds.apiSecret)
    try {
      const participants = await client.listParticipants(roomName)
      return participants.map((participant) => ({
        identity: participant.identity,
        name: participant.name || participant.identity,
        metadata: participant.metadata || null,
      }))
    } catch {
      return []
    }
  }

  async createParticipantToken(input: {
    roomName: string
    identity: string
    name: string
    role: StudioMeetParticipantRole
    avatarUrl?: string | null
    canShareScreen: boolean
    ttlSeconds?: number
  }): Promise<string> {
    const creds = await this.requireCredentials()
    const token = new AccessToken(creds.apiKey, creds.apiSecret, {
      identity: input.identity,
      name: input.name,
      ttl: input.ttlSeconds ?? 60 * 120,
      metadata: JSON.stringify({
        role: input.role,
        avatarUrl: input.avatarUrl ?? null,
      }),
    })

    token.addGrant({
      roomJoin: true,
      room: input.roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    })

    return token.toJwt()
  }

  async muteParticipantTrack(input: {
    roomName: string
    identity: string
    trackSid: string
    muted: boolean
  }): Promise<void> {
    const creds = await this.requireCredentials()
    const client = new RoomServiceClient(toHttpUrl(creds.livekitUrl), creds.apiKey, creds.apiSecret)
    await client.mutePublishedTrack(input.roomName, input.identity, input.trackSid, input.muted)
  }

  async removeParticipant(input: { roomName: string; identity: string }): Promise<void> {
    const creds = await this.requireCredentials()
    const client = new RoomServiceClient(toHttpUrl(creds.livekitUrl), creds.apiKey, creds.apiSecret)
    await client.removeParticipant(input.roomName, input.identity)
  }

  async deleteRoom(roomName: string): Promise<void> {
    const creds = await this.requireCredentials()
    const client = new RoomServiceClient(toHttpUrl(creds.livekitUrl), creds.apiKey, creds.apiSecret)
    try {
      await client.deleteRoom(roomName)
    } catch (error) {
      const status = (error as { status?: number } | null)?.status
      const code = (error as { code?: string } | null)?.code
      const message = error instanceof Error ? error.message : String(error ?? "")
      if (status === 404 || code === "not_found" || /not found|does not exist/i.test(message)) {
        return
      }
      throw error
    }
  }

  async verifyWebhook(
    rawBody: string,
    authHeader: string | null,
  ): Promise<LiveKitWebhookEventPayload | null> {
    if (!authHeader) return null
    const creds = await this.requireCredentials()
    const receiver = new WebhookReceiver(creds.apiKey, creds.apiSecret)
    const event = await receiver.receive(rawBody, authHeader)
    return {
      eventId: event.id ?? null,
      event: event.event,
      roomName: event.room?.name ?? null,
      participantIdentity: event.participant?.identity ?? null,
      participantName: event.participant?.name ?? null,
    }
  }
}

export const liveKitRoomService = new LiveKitRoomService()
