import { NotificationType } from "@prisma/client"
import type { IStudioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { ILiveKitRoomProvider } from "@/app/api/services/studioMeet/ILiveKitRoomProvider"
import type { NotificationService } from "@/app/api/services/notifications/NotificationService"
import type { StudioMeetRecordingsUseCase } from "./StudioMeetRecordingsUseCase"
import { Output } from "@/lib/output"
import { buildStudioMeetPath } from "@/lib/studio-meet/room-rules"

export class ProcessLiveKitWebhookUseCase {
  constructor(
    private readonly repository: IStudioMeetRepository,
    private readonly liveKit: ILiveKitRoomProvider,
    private readonly notifications: Pick<NotificationService, "createSystemNotification">,
    private readonly recordings?: Pick<StudioMeetRecordingsUseCase, "finalizeRoomIfPendingChunks">,
  ) {}

  async execute(rawBody: string, authHeader: string | null): Promise<Output> {
    const eventPayload = await this.liveKit.verifyWebhook(rawBody, authHeader)
    if (!eventPayload) {
      return new Output(false, [], ["Assinatura do webhook LiveKit inválida."], null)
    }

    if (!eventPayload.roomName) {
      return new Output(true, [], [], { ignored: true })
    }

    const room = await this.repository.findRoomByCode(eventPayload.roomName)
    if (!room) {
      return new Output(true, [], [], { ignored: true, reason: "room_not_found" })
    }

    if (eventPayload.event === "room_started" || eventPayload.event === "participant_joined") {
      if (room.status === "scheduled") {
        await this.repository.updateRoomStatus(room.id, "live", null)
      }

      if (
        eventPayload.event === "participant_joined" &&
        eventPayload.participantIdentity?.startsWith("guest:")
      ) {
        if (
          eventPayload.eventId &&
          (await this.repository.hasProcessedGuestJoinWebhookEvent?.(room.code, eventPayload.eventId))
        ) {
          return new Output(true, [], [], {
            processed: true,
            deduplicated: true,
            event: eventPayload.event,
            roomCode: room.code,
          })
        }

        const guestName = eventPayload.participantName?.trim() || "Convidado"
        await this.notifications.createSystemNotification({
          recipientProfileId: room.organizerProfileId,
          teamId: room.teamId,
          type: NotificationType.MEETING_REMINDER,
          message: `${guestName} entrou na sala "${room.title}".`,
          metadata: {
            roomCode: room.code,
            meetingLink: buildStudioMeetPath(room.code),
            livekitEventId: eventPayload.eventId ?? null,
          },
        })
      }
    } else if (eventPayload.event === "room_finished") {
      if (room.status !== "ended") {
        await this.repository.updateRoomStatus(room.id, "ended", new Date())
      }
      await this.recordings?.finalizeRoomIfPendingChunks(room.id).catch((error) => {
        console.error("[ProcessLiveKitWebhookUseCase] Falha ao finalizar gravação:", error)
      })
    }

    return new Output(true, [], [], {
      processed: true,
      event: eventPayload.event,
      roomCode: room.code,
    })
  }
}
