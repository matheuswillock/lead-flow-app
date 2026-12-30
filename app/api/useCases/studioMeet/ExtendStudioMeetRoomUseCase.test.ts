import { describe, expect, it } from "bun:test"
import type {
  IStudioMeetRepository,
  StudioMeetRoomRecord,
} from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { IStudioMeetScheduler } from "@/app/api/services/studioMeet/IStudioMeetScheduler"
import { ExtendStudioMeetRoomUseCase } from "./ExtendStudioMeetRoomUseCase"

function makeRoom(extendedMinutes = 0): StudioMeetRoomRecord {
  const now = new Date()
  return {
    id: "room-1",
    teamId: "team-1",
    leadId: null,
    organizerProfileId: "org-1",
    code: "cs-9999-1111",
    title: "Sala Prorrogação",
    status: "live",
    startsAt: now,
    endsAt: new Date(now.getTime() + 30 * 60_000),
    durationMinutes: 30,
    extendedMinutes,
    maxParticipants: 15,
    endedAt: null,
    createdAt: now,
    updatedAt: now,
    lead: null,
    organizer: { id: "org-1", fullName: "Org", email: "org@test.com" },
  }
}

describe("ExtendStudioMeetRoomUseCase", () => {
  it("prorroga em +15 min e retorna contexto da próxima reunião", async () => {
    const room = makeRoom(0)
    let scheduledAt: Date | null = null

    const repo = {
      findRoomByCode: async () => room,
      isProfileMemberOrMasterOfTeam: async () => true,
      extendRoom: async (_id: string, input: { endsAt: Date; extendedMinutes: number }) => ({
        ...room,
        endsAt: input.endsAt,
        extendedMinutes: input.extendedMinutes,
      }),
      findNextScheduledMeetingForOrganizer: async () => ({
        id: "next-1",
        title: "Próxima Reunião",
        startsAt: new Date(room.endsAt.getTime() + 10 * 60_000),
      }),
    } as unknown as IStudioMeetRepository

    const scheduler: IStudioMeetScheduler = {
      scheduleCloseRoom: async (_id, endsAt) => {
        scheduledAt = endsAt
      },
      unscheduleCloseRoom: async () => {},
    }

    const useCase = new ExtendStudioMeetRoomUseCase(repo, scheduler)
    const res = await useCase.extend({
      teamId: "team-1",
      code: room.code,
      actorProfileId: "org-1",
    })

    expect(res.isValid).toBe(true)
    expect(res.result.room.extendedMinutes).toBe(15)
    expect(res.result.remainingExtensionMinutes).toBe(30)
    expect(res.result.nextMeeting?.title).toBe("Próxima Reunião")
    expect(scheduledAt).not.toBeNull()
  })

  it("rejeita prorrogação acima de +45 minutos acumulados", async () => {
    const room = makeRoom(45)
    const repo = {
      findRoomByCode: async () => room,
      isProfileMemberOrMasterOfTeam: async () => true,
    } as unknown as IStudioMeetRepository

    const scheduler: IStudioMeetScheduler = {
      scheduleCloseRoom: async () => {},
      unscheduleCloseRoom: async () => {},
    }

    const useCase = new ExtendStudioMeetRoomUseCase(repo, scheduler)
    const res = await useCase.extend({
      teamId: "team-1",
      code: room.code,
      actorProfileId: "org-1",
    })

    expect(res.isValid).toBe(false)
    expect(res.errorMessages[0]).toContain("+45 min")
  })
})
