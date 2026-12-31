import type {
  IStudioMeetRepository,
  StudioMeetQualitySampleInput,
} from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { ILiveKitRoomProvider } from "@/app/api/services/studioMeet/ILiveKitRoomProvider"
import type { IStudioMeetScheduler } from "@/app/api/services/studioMeet/IStudioMeetScheduler"
import type { StudioMeetRecordingsUseCase } from "./StudioMeetRecordingsUseCase"
import { Output } from "@/lib/output"
import {
  STUDIO_MEET_MAX_PARTICIPANTS,
  buildStudioMeetPath,
  buildStudioMeetRoomCode,
} from "@/lib/studio-meet/room-rules"

export interface CreateStudioMeetRoomInput {
  teamId: string
  organizerProfileId: string
  title: string
  startsAt: Date
  durationMinutes?: number
  leadId?: string | null
}

export class StudioMeetRoomsUseCase {
  constructor(
    private readonly repository: IStudioMeetRepository,
    private readonly liveKit: ILiveKitRoomProvider,
    private readonly scheduler: IStudioMeetScheduler,
    private readonly recordings?: Pick<
      StudioMeetRecordingsUseCase,
      "finalizeRoomIfPendingChunks" | "cleanupExpiredRecordings"
    >,
  ) {}

  async listRooms(teamId: string): Promise<Output> {
    if (!teamId) {
      return new Output(false, [], ["Time não informado."], null)
    }

    const rooms = await this.repository.listRoomsByTeam(teamId)
    return new Output(true, [], [], { rooms })
  }

  async createRoom(input: CreateStudioMeetRoomInput): Promise<Output> {
    const title = input.title.trim()
    if (!title) {
      return new Output(false, [], ["Informe o título da reunião."], null)
    }
    if (Number.isNaN(input.startsAt.getTime())) {
      return new Output(false, [], ["Data de início inválida."], null)
    }

    const durationMinutes = Math.min(240, Math.max(15, Math.round(input.durationMinutes ?? 30)))
    const endsAt = new Date(input.startsAt.getTime() + durationMinutes * 60_000)

    let code = buildStudioMeetRoomCode()
    const existing = await this.repository.findRoomByCode(code)
    if (existing) {
      code = buildStudioMeetRoomCode()
    }

    const room = await this.repository.createRoom({
      teamId: input.teamId,
      leadId: input.leadId ?? null,
      organizerProfileId: input.organizerProfileId,
      code,
      title,
      startsAt: input.startsAt,
      endsAt,
      durationMinutes,
      maxParticipants: STUDIO_MEET_MAX_PARTICIPANTS,
    })

    await this.scheduler.scheduleCloseRoom(room.id, room.endsAt)

    return new Output(true, ["Sala Studio Meet criada com sucesso."], [], {
      room,
      path: buildStudioMeetPath(room.code),
    })
  }

  async closeRoom(input: { teamId: string; code: string; actorProfileId: string }): Promise<Output> {
    const room = await this.repository.findRoomByCode(input.code)
    if (!room || room.teamId !== input.teamId) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }

    const hasPermission =
      room.organizerProfileId === input.actorProfileId ||
      (await this.repository.isProfileMemberOrMasterOfTeam(input.teamId, input.actorProfileId))

    if (!hasPermission) {
      return new Output(false, [], ["Sem permissão para encerrar esta sala."], null)
    }

    try {
      await this.liveKit.deleteRoom(room.code)
    } catch (error) {
      console.error("[StudioMeetRoomsUseCase] Falha ao remover sala no LiveKit:", error)
      return new Output(false, [], ["Falha ao encerrar a sala no servidor de vídeo. Tente novamente."], null)
    }

    const updated = await this.repository.updateRoomStatus(room.id, "ended", new Date())
    await this.scheduler.unscheduleCloseRoom(room.id)
    await this.recordings?.finalizeRoomIfPendingChunks(room.id).catch((error) => {
      console.error("[StudioMeetRoomsUseCase] Falha ao finalizar chunks pendentes:", error)
    })

    return new Output(true, ["Sala encerrada com sucesso."], [], { room: updated })
  }

  async closeExpiredRooms(now: Date = new Date()): Promise<Output> {
    const expiredRooms = await this.repository.findExpiredActiveRooms(now)
    let closedCount = 0

    for (const room of expiredRooms) {
      try {
        await this.liveKit.deleteRoom(room.code)
      } catch (error) {
        console.error(`[StudioMeetRoomsUseCase] Falha ao encerrar sala ${room.code} no LiveKit:`, error)
        continue
      }

      await this.repository.updateRoomStatus(room.id, "ended", now)
      await this.scheduler.unscheduleCloseRoom(room.id)
      await this.recordings?.finalizeRoomIfPendingChunks(room.id).catch((error) => {
        console.error(`[StudioMeetRoomsUseCase] Falha ao finalizar chunks da sala ${room.code}:`, error)
      })
      closedCount += 1
    }

    await this.recordings?.cleanupExpiredRecordings(now).catch((error) => {
      console.error("[StudioMeetRoomsUseCase] Falha ao limpar gravações expiradas:", error)
    })

    return new Output(true, [], [], { closedCount })
  }

  async recordQualitySamples(input: {
    teamId?: string
    code: string
    participantIdentity: string
    samples: Array<Omit<StudioMeetQualitySampleInput, "roomId" | "participantIdentity">>
  }): Promise<Output> {
    const room = await this.repository.findRoomByCode(input.code)
    if (!room || (input.teamId && room.teamId !== input.teamId)) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }

    if (input.samples.length === 0) {
      return new Output(true, [], [], { recorded: 0 })
    }

    await this.repository.insertQualitySamples(
      input.samples.slice(0, 10).map((sample) => ({
        roomId: room.id,
        participantIdentity: input.participantIdentity,
        resolutionHeight: sample.resolutionHeight ?? null,
        fps: sample.fps ?? null,
        bitrateKbps: sample.bitrateKbps ?? null,
        packetLossPercent: sample.packetLossPercent ?? null,
        rttMs: sample.rttMs ?? null,
        qualityLimitationReason: sample.qualityLimitationReason ?? null,
      })),
    )

    return new Output(true, [], [], { recorded: Math.min(10, input.samples.length) })
  }
}
