import type { IStudioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { IStudioMeetScheduler } from "@/app/api/services/studioMeet/IStudioMeetScheduler"
import { Output } from "@/lib/output"
import {
  STUDIO_MEET_EXTENSION_STEP_MINUTES,
  STUDIO_MEET_MAX_EXTENSION_MINUTES,
  canExtendStudioMeetRoom,
} from "@/lib/studio-meet/room-rules"

export class ExtendStudioMeetRoomUseCase {
  constructor(
    private readonly repository: IStudioMeetRepository,
    private readonly scheduler: IStudioMeetScheduler,
  ) {}

  async getContext(input: { teamId: string; code: string }): Promise<Output> {
    const room = await this.repository.findRoomByCode(input.code)
    if (!room || room.teamId !== input.teamId) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }

    const nextMeeting = await this.repository.findNextScheduledMeetingForOrganizer(
      room.teamId,
      room.organizerProfileId,
      room.endsAt,
      room.id,
    )

    const remainingExtensionMinutes = Math.max(
      0,
      STUDIO_MEET_MAX_EXTENSION_MINUTES - room.extendedMinutes,
    )

    return new Output(true, [], [], {
      endsAt: room.endsAt.toISOString(),
      extendedMinutes: room.extendedMinutes,
      remainingExtensionMinutes,
      canExtend:
        room.status !== "ended" &&
        room.status !== "cancelled" &&
        canExtendStudioMeetRoom(room.extendedMinutes, STUDIO_MEET_EXTENSION_STEP_MINUTES),
      nextMeeting: nextMeeting
        ? {
            id: nextMeeting.id,
            title: nextMeeting.title,
            startsAt: nextMeeting.startsAt.toISOString(),
          }
        : null,
    })
  }

  async extend(input: {
    teamId: string
    code: string
    actorProfileId: string
    incrementMinutes?: number
  }): Promise<Output> {
    const room = await this.repository.findRoomByCode(input.code)
    if (!room || room.teamId !== input.teamId) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }

    if (room.status === "ended" || room.status === "cancelled") {
      return new Output(false, [], ["Não é possível prorrogar uma sala encerrada."], null)
    }

    const canExtendActor =
      room.organizerProfileId === input.actorProfileId ||
      (await this.repository.isProfileMemberOrMasterOfTeam(input.teamId, input.actorProfileId))

    if (!canExtendActor) {
      return new Output(false, [], ["Sem permissão para prorrogar esta sala."], null)
    }

    const increment = input.incrementMinutes ?? STUDIO_MEET_EXTENSION_STEP_MINUTES
    if (!canExtendStudioMeetRoom(room.extendedMinutes, increment)) {
      return new Output(
        false,
        [],
        [`Limite máximo de prorrogação (+${STUDIO_MEET_MAX_EXTENSION_MINUTES} min) atingido.`],
        null,
      )
    }

    const newEndsAt = new Date(room.endsAt.getTime() + increment * 60_000)
    const newExtendedMinutes = room.extendedMinutes + increment

    const updated = await this.repository.extendRoom(room.id, {
      endsAt: newEndsAt,
      extendedMinutes: newExtendedMinutes,
    })

    if (!updated) {
      return new Output(false, [], ["Falha ao atualizar horário da sala."], null)
    }

    await this.scheduler.scheduleCloseRoom(updated.id, updated.endsAt)

    const nextMeeting = await this.repository.findNextScheduledMeetingForOrganizer(
      updated.teamId,
      updated.organizerProfileId,
      updated.endsAt,
      updated.id,
    )

    return new Output(true, [`Reunião prorrogada em +${increment} minutos.`], [], {
      room: updated,
      remainingExtensionMinutes: Math.max(
        0,
        STUDIO_MEET_MAX_EXTENSION_MINUTES - updated.extendedMinutes,
      ),
      nextMeeting: nextMeeting
        ? {
            id: nextMeeting.id,
            title: nextMeeting.title,
            startsAt: nextMeeting.startsAt.toISOString(),
          }
        : null,
    })
  }
}
