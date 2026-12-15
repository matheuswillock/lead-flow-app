import { describe, expect, it, mock } from "bun:test"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { ListConversationsUseCase } from "./ListConversationsUseCase"

const TAG = "11111111-1111-4111-8111-111111111111"
const PROFILE = "33333333-3333-4333-8333-333333333333"

const MANAGER: TeamAccess = {
  supabaseId: "supa-1",
  teamId: "team-1",
  profileId: "profile-1",
  profileEmail: "user@test.com",
  profileName: "Gestor",
  isMaster: false,
  managerId: "master-1",
  canCreateAccountUsers: false,
  canManageAccountTeams: false,
  canTransferAccountLeads: false,
  canViewAllTeams: false,
  canManageTeamWhatsApp: true,
  userTimezone: "America/Sao_Paulo",
  teamMember: { role: "manager", functions: [] },
} as TeamAccess

function makeFixture() {
  const listConversations = mock(async () => ({ items: [], nextCursor: null }))
  const repo = { listConversations } as unknown as IWhatsAppStudioRepository
  const featureAccess = {
    hasTeamFeatureAccess: mock(async () => true),
  } as unknown as IFeatureAccessService
  return { listConversations, useCase: new ListConversationsUseCase(repo, featureAccess) }
}

describe("ListConversationsUseCase filters", () => {
  it("forwards every filter to the repository unchanged", async () => {
    const { listConversations, useCase } = makeFixture()

    const result = await useCase.listConversations({
      access: MANAGER,
      tagIds: [TAG],
      leadStatuses: ["scheduled", "invoicePayment"],
      responsibleIds: [PROFILE, "none"],
      sdrIds: ["none"],
      closerIds: [PROFILE],
    })

    expect(result.status).toBe(200)
    expect(listConversations).toHaveBeenCalledWith(
      expect.objectContaining({
        tagIds: [TAG],
        leadStatuses: ["scheduled", "invoicePayment"],
        responsibleIds: [PROFILE, "none"],
        sdrIds: ["none"],
        closerIds: [PROFILE],
      }),
    )
  })

  it("keeps working without any filter (all optional)", async () => {
    const { listConversations, useCase } = makeFixture()

    const result = await useCase.listConversations({ access: MANAGER })

    expect(result.status).toBe(200)
    expect(listConversations).toHaveBeenCalledWith(
      expect.objectContaining({ tagIds: undefined, responsibleIds: undefined }),
    )
  })

  it("rejects a malformed tag id with 400 before querying", async () => {
    const { listConversations, useCase } = makeFixture()

    const result = await useCase.listConversations({ access: MANAGER, tagIds: ["abc"] })

    expect(result.status).toBe(400)
    expect(result.output.errorMessages).toEqual(["Etiqueta inválida no filtro"])
    expect(listConversations).not.toHaveBeenCalled()
  })

  it("rejects an unknown lead status with 400 before querying", async () => {
    const { listConversations, useCase } = makeFixture()

    const result = await useCase.listConversations({ access: MANAGER, leadStatuses: ["ganho"] })

    expect(result.status).toBe(400)
    expect(listConversations).not.toHaveBeenCalled()
  })
})
