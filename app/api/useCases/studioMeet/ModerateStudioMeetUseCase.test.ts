import { describe, expect, it } from "bun:test"
import type {
  IStudioMeetRepository,
  StudioMeetRoomRecord,
} from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { ILiveKitRoomProvider } from "@/app/api/services/studioMeet/ILiveKitRoomProvider"
import { ModerateStudioMeetUseCase } from "./ModerateStudioMeetUseCase"

const baseRoom: StudioMeetRoomRecord = {
  id: "room-1",
  teamId: "team-1",
  leadId: null,
  organizerProfileId: "org-1",
  code: "cs-1234-5678",
  title: "Sala Teste",
  status: "live",
  startsAt: new Date(),
  endsAt: new Date(Date.now() + 30 * 60_000),
  durationMinutes: 30,
  extendedMinutes: 0,
  maxParticipants: 15,
  endedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  lead: null,
  organizer: { id: "org-1", fullName: "Org", email: "org@test.com" },
}

describe("ModerateStudioMeetUseCase", () => {
  it("silencia faixa e grava log de auditoria quando membro do time modera", async () => {
    let mutedCalled = false
    let logCreated = false

    const repo = {
      findRoomByCode: async () => baseRoom,
      isProfileMemberOrMasterOfTeam: async () => true,
      createModerationLog: async () => {
        logCreated = true
      },
    } as unknown as IStudioMeetRepository

    const liveKit = {
      muteParticipantTrack: async () => {
        mutedCalled = true
      },
      removeParticipant: async () => {},
    } as unknown as ILiveKitRoomProvider

    const useCase = new ModerateStudioMeetUseCase(repo, liveKit)
    const result = await useCase.execute({
      teamId: "team-1",
      code: baseRoom.code,
      actorProfileId: "member-2",
      targetIdentity: "guest:abc123",
      action: "mute_audio",
      trackSid: "TR_123",
    })

    expect(result.isValid).toBe(true)
    expect(mutedCalled).toBe(true)
    expect(logCreated).toBe(true)
  })

  it("impede membro fora do time de moderar a sala", async () => {
    const repo = {
      findRoomByCode: async () => baseRoom,
      isProfileMemberOrMasterOfTeam: async () => false,
    } as unknown as IStudioMeetRepository

    const liveKit = {} as ILiveKitRoomProvider
    const useCase = new ModerateStudioMeetUseCase(repo, liveKit)

    const result = await useCase.execute({
      teamId: "team-1",
      code: baseRoom.code,
      actorProfileId: "outsider",
      targetIdentity: "guest:abc123",
      action: "kick",
    })

    expect(result.isValid).toBe(false)
    expect(result.errorMessages[0]).toContain("organizadores")
  })
})
