import { randomUUID } from "node:crypto"
import type { IStudioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { ILiveKitRoomProvider } from "@/app/api/services/studioMeet/ILiveKitRoomProvider"
import { LiveKitNotConfiguredError } from "@/app/api/services/studioMeet/LiveKitRoomService"
import { Output } from "@/lib/output"
import {
  normalizeRecordingQualityPreset,
  STUDIO_MEET_DEFAULT_CHUNK_MINUTES,
  STUDIO_MEET_DEFAULT_RETENTION_DAYS,
} from "@/lib/studio-meet/recording-config"
import {
  STUDIO_MEET_EMPTY_TIMEOUT_SECONDS,
  isWithinStudioMeetJoinWindow,
} from "@/lib/studio-meet/room-rules"

export class IssueStudioMeetTokenUseCase {
  constructor(
    private readonly repository: IStudioMeetRepository,
    private readonly liveKit: ILiveKitRoomProvider,
  ) {}

  async issueForTeamMember(input: {
    teamId: string
    code: string
    profileId: string
    displayName: string
    isDesktop?: boolean
  }): Promise<Output> {
    const room = await this.repository.findRoomByCode(input.code)
    if (!room || room.teamId !== input.teamId) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }

    if (room.status === "ended" || room.status === "cancelled") {
      return new Output(false, [], ["Esta reunião já foi encerrada."], null)
    }

    const isMember =
      room.organizerProfileId === input.profileId ||
      (await this.repository.isProfileMemberOrMasterOfTeam(input.teamId, input.profileId))

    if (!isMember) {
      return new Output(false, [], ["Você não pertence a este time."], null)
    }

    const windowCheck = isWithinStudioMeetJoinWindow(room.startsAt, room.endsAt)
    if (!windowCheck.allowed) {
      return new Output(
        false,
        [],
        [
          windowCheck.reason === "too_early"
            ? "A sala abre 15 minutos antes do horário agendado."
            : "O horário desta reunião já foi encerrado.",
        ],
        { opensAt: windowCheck.opensAt.toISOString(), reason: windowCheck.reason },
      )
    }

    try {
      const serverUrl = await this.liveKit.getServerUrl()
      if (!serverUrl) {
        return new Output(false, [], ["Studio Meet não está configurado no Backoffice."], null)
      }

      await this.liveKit.ensureRoom({
        roomName: room.code,
        maxParticipants: room.maxParticipants,
        emptyTimeoutSeconds: STUDIO_MEET_EMPTY_TIMEOUT_SECONDS,
      })

      const role = room.organizerProfileId === input.profileId ? "organizer" : "co_organizer"
      const identity = `member:${input.profileId}`
      const avatarUrl = (await this.repository.getProfileAvatarUrl?.(input.profileId)) ?? null
      const token = await this.liveKit.createParticipantToken({
        roomName: room.code,
        identity,
        name: input.displayName.trim() || "Corretor",
        role,
        avatarUrl,
        canShareScreen: input.isDesktop !== false,
      })

      const backofficeConfig = await this.repository.getBackofficeConfig?.()
      return new Output(true, [], [], {
        token,
        serverUrl,
        role,
        identity,
        room,
        recordingConfig: {
          chunkDurationMinutes:
            backofficeConfig?.recordingChunkDurationMinutes ?? STUDIO_MEET_DEFAULT_CHUNK_MINUTES,
          retentionDays:
            backofficeConfig?.recordingRetentionDays ?? STUDIO_MEET_DEFAULT_RETENTION_DAYS,
          qualityPreset: normalizeRecordingQualityPreset(backofficeConfig?.recordingQualityPreset),
        },
      })
    } catch (error) {
      if (error instanceof LiveKitNotConfiguredError) {
        return new Output(false, [], [error.message], null)
      }
      throw error
    }
  }

  async getPublicRoomInfo(code: string): Promise<Output> {
    const room = await this.repository.findRoomByCode(code)
    if (!room) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }

    const windowCheck = isWithinStudioMeetJoinWindow(room.startsAt, room.endsAt)
    return new Output(true, [], [], {
      room: {
        code: room.code,
        title: room.title,
        status: room.status,
        startsAt: room.startsAt.toISOString(),
        endsAt: room.endsAt.toISOString(),
        organizerName: room.organizer.fullName ?? "Corretor",
      },
      joinWindow: {
        allowed: room.status !== "ended" && room.status !== "cancelled" && windowCheck.allowed,
        reason:
          room.status === "ended" || room.status === "cancelled"
            ? "ended"
            : windowCheck.reason,
        opensAt: windowCheck.opensAt.toISOString(),
      },
    })
  }

  async issueForGuest(input: {
    code: string
    guestName: string
    isDesktop?: boolean
  }): Promise<Output> {
    const guestName = input.guestName.trim()
    if (guestName.length < 2) {
      return new Output(false, [], ["Informe seu nome para entrar na sala."], null)
    }

    const room = await this.repository.findRoomByCode(input.code)
    if (!room) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }

    if (room.status === "ended" || room.status === "cancelled") {
      return new Output(false, [], ["Esta reunião já foi encerrada."], null)
    }

    const windowCheck = isWithinStudioMeetJoinWindow(room.startsAt, room.endsAt)
    if (!windowCheck.allowed) {
      return new Output(
        false,
        [],
        [
          windowCheck.reason === "too_early"
            ? "A sala abre 15 minutos antes do horário agendado."
            : "O horário desta reunião já foi encerrado.",
        ],
        { opensAt: windowCheck.opensAt.toISOString(), reason: windowCheck.reason },
      )
    }

    try {
      const serverUrl = await this.liveKit.getServerUrl()
      if (!serverUrl) {
        return new Output(false, [], ["Studio Meet não está disponível no momento."], null)
      }

      await this.liveKit.ensureRoom({
        roomName: room.code,
        maxParticipants: room.maxParticipants,
        emptyTimeoutSeconds: STUDIO_MEET_EMPTY_TIMEOUT_SECONDS,
      })

      const participants = await this.liveKit.listParticipants(room.code)
      if (participants.length >= room.maxParticipants) {
        return new Output(false, [], ["Esta sala atingiu o limite máximo de participantes."], null)
      }

      const identity = `guest:${randomUUID().slice(0, 8)}`
      const token = await this.liveKit.createParticipantToken({
        roomName: room.code,
        identity,
        name: guestName,
        role: "guest",
        canShareScreen: input.isDesktop !== false,
      })

      return new Output(true, [], [], {
        token,
        serverUrl,
        role: "guest",
        identity,
        room: {
          code: room.code,
          title: room.title,
          status: room.status,
          startsAt: room.startsAt.toISOString(),
          endsAt: room.endsAt.toISOString(),
        },
      })
    } catch (error) {
      if (error instanceof LiveKitNotConfiguredError) {
        return new Output(false, [], ["Studio Meet não está disponível no momento."], null)
      }
      throw error
    }
  }
}
