import { describe, expect, it } from "bun:test"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { GetWhatsAppContactProfileUseCase } from "./GetWhatsAppContactProfileUseCase"

const access = {
  teamId: "team-1",
  profileId: "profile-1",
  teamMember: { role: "operator", functions: ["SDR"] },
} as TeamAccess

describe("GetWhatsAppContactProfileUseCase", () => {
  it("returns profile details only for a visible conversation with an active connection", async () => {
    let requested: Record<string, unknown> = {}
    const repository = {
      findConversationById: async () => ({
        id: "conversation-1",
        teamId: "team-1",
        connectionId: "connection-1",
        contactPhone: "5511999998888",
        responsibleProfileId: "profile-1",
      }),
      findConnectionByTeamId: async () => ({
        sessionId: "session-1",
        isEnabled: true,
        status: "connected",
      }),
    } as unknown as IWhatsAppStudioRepository
    const provider = {
      getContactProfile: async (input: Record<string, unknown>) => {
        requested = input
        return { phone: "5511999998888", isOnWhatsApp: true }
      },
    } as unknown as IDApiWhatsAppProvider
    const featureAccess = {
      hasTeamFeatureAccess: async () => true,
    } as unknown as IFeatureAccessService

    const result = await new GetWhatsAppContactProfileUseCase(
      repository,
      provider,
      featureAccess,
    ).execute({ access, conversationId: "conversation-1" })

    expect(result.status).toBe(200)
    expect(result.output.isValid).toBe(true)
    expect(requested).toEqual({
      sessionId: "session-1",
      phone: "5511999998888",
      force: true,
    })
  })
})
