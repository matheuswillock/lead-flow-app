import { describe, expect, it } from "bun:test"
import type {
  IStudioMeetRepository,
  StudioMeetRoomRecord,
} from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { ILiveKitRoomProvider } from "@/app/api/services/studioMeet/ILiveKitRoomProvider"
import { IssueStudioMeetTokenUseCase } from "./IssueStudioMeetTokenUseCase"

function makeRoom(overrides: Partial<StudioMeetRoomRecord> = {}): StudioMeetRoomRecord {
  const now = Date.now()
  return {
    id: "room-1",
    teamId: "team-1",
    leadId: null,
    organizerProfileId: "org-1",
    code: "cs-abcd-efgh",
    title: "Reunião de Apresentação",
    status: "scheduled",
    startsAt: new Date(now - 5 * 60_000),
    endsAt: new Date(now + 25 * 60_000),
    durationMinutes: 30,
    extendedMinutes: 0,
    maxParticipants: 15,
    endedAt: null,
    createdAt: new Date(now),
    updatedAt: new Date(now),
    lead: null,
    organizer: { id: "org-1", fullName: "Corretor Teste", email: "org@test.com" },
    ...overrides,
  }
}

function makeDeps(room: StudioMeetRoomRecord | null, participantsCount = 0) {
  const repo = {
    findRoomByCode: async () => room,
    isProfileMemberOrMasterOfTeam: async () => true,
    getProfileAvatarUrl: async () => "https://cdn.example/corretor.png",
  } as unknown as IStudioMeetRepository

  let issuedRole = ""
  let issuedAvatarUrl: string | null | undefined = undefined
  const liveKit = {
    getServerUrl: async () => "wss://studio.livekit.cloud",
    ensureRoom: async () => {},
    listParticipants: async () =>
      Array.from({ length: participantsCount }, (_, i) => ({
        identity: `p-${i}`,
        name: `P${i}`,
        metadata: null,
      })),
    createParticipantToken: async (input: { role: string; avatarUrl?: string | null }) => {
      issuedRole = input.role
      issuedAvatarUrl = input.avatarUrl
      return "jwt-token-mock"
    },
  } as unknown as ILiveKitRoomProvider

  return { repo, liveKit, getIssuedRole: () => issuedRole, getIssuedAvatarUrl: () => issuedAvatarUrl }
}

describe("IssueStudioMeetTokenUseCase", () => {
  it("atribui papel organizer ao organizador e co_organizer a outro membro do time", async () => {
    const room = makeRoom()
    const { repo, liveKit, getIssuedRole, getIssuedAvatarUrl } = makeDeps(room)
    const useCase = new IssueStudioMeetTokenUseCase(repo, liveKit)

    const orgRes = await useCase.issueForTeamMember({
      teamId: "team-1",
      code: room.code,
      profileId: "org-1",
      displayName: "Organizador",
    })
    expect(orgRes.isValid).toBe(true)
    expect(getIssuedRole()).toBe("organizer")
    expect(getIssuedAvatarUrl()).toBe("https://cdn.example/corretor.png")

    const coOrgRes = await useCase.issueForTeamMember({
      teamId: "team-1",
      code: room.code,
      profileId: "member-2",
      displayName: "Colega",
    })
    expect(coOrgRes.isValid).toBe(true)
    expect(getIssuedRole()).toBe("co_organizer")
  })

  it("bloqueia entrada antes de 15 minutos do horário agendado", async () => {
    const future = new Date(Date.now() + 40 * 60_000)
    const room = makeRoom({ startsAt: future, endsAt: new Date(future.getTime() + 30 * 60_000) })
    const { repo, liveKit } = makeDeps(room)
    const useCase = new IssueStudioMeetTokenUseCase(repo, liveKit)

    const res = await useCase.issueForGuest({ code: room.code, guestName: "Maria" })
    expect(res.isValid).toBe(false)
    expect(res.errorMessages[0]).toContain("15 minutos")
  })

  it("bloqueia convidado quando sala atinge 15 participantes", async () => {
    const room = makeRoom()
    const { repo, liveKit } = makeDeps(room, 15)
    const useCase = new IssueStudioMeetTokenUseCase(repo, liveKit)

    const res = await useCase.issueForGuest({ code: room.code, guestName: "João" })
    expect(res.isValid).toBe(false)
    expect(res.errorMessages[0]).toContain("limite máximo")
  })
})
