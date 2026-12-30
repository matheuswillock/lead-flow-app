import type { StudioMeetModerationAction } from "@prisma/client"
import type { IStudioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { ILiveKitRoomProvider } from "@/app/api/services/studioMeet/ILiveKitRoomProvider"
import { Output } from "@/lib/output"

export interface ModerateStudioMeetInput {
  teamId: string
  code: string
  actorProfileId: string
  targetIdentity: string
  action: StudioMeetModerationAction
  trackSid?: string
}

export class ModerateStudioMeetUseCase {
  constructor(
    private readonly repository: IStudioMeetRepository,
    private readonly liveKit: ILiveKitRoomProvider,
  ) {}

  async execute(input: ModerateStudioMeetInput): Promise<Output> {
    const room = await this.repository.findRoomByCode(input.code)
    if (!room || room.teamId !== input.teamId) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }

    if (room.status === "ended" || room.status === "cancelled") {
      return new Output(false, [], ["A sala já foi encerrada."], null)
    }

    const canModerate =
      room.organizerProfileId === input.actorProfileId ||
      (await this.repository.isProfileMemberOrMasterOfTeam(input.teamId, input.actorProfileId))

    if (!canModerate) {
      return new Output(false, [], ["Apenas organizadores podem moderar esta sala."], null)
    }

    const actorIdentity = `member:${input.actorProfileId}`
    if (input.action === "kick" && input.targetIdentity === actorIdentity) {
      return new Output(false, [], ["Você não pode remover a si mesmo da sala."], null)
    }

    if (input.action === "kick") {
      await this.liveKit.removeParticipant({
        roomName: room.code,
        identity: input.targetIdentity,
      })
    } else {
      if (!input.trackSid) {
        return new Output(false, [], ["Identificador da faixa de mídia não informado."], null)
      }
      await this.liveKit.muteParticipantTrack({
        roomName: room.code,
        identity: input.targetIdentity,
        trackSid: input.trackSid,
        muted: true,
      })
    }

    await this.repository.createModerationLog({
      roomId: room.id,
      actorProfileId: input.actorProfileId,
      targetIdentity: input.targetIdentity,
      action: input.action,
    })

    return new Output(true, ["Ação de moderação aplicada com sucesso."], [], {
      action: input.action,
      targetIdentity: input.targetIdentity,
    })
  }
}
