import { describe, expect, it, mock } from "bun:test"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type {
  ConversationSummaryRecord,
  IWhatsAppStudioRepository,
  TeamLeadForWhatsApp,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import { LinkConversationLeadUseCase } from "./LinkConversationLeadUseCase"

/**
 * Atrelar lead à conversa deixa chat e lead com os mesmos donos:
 * - lead com SDR/CLOSER: a conversa adota os do lead;
 * - lead sem dono e conversa com dono: o lead recebe os da conversa;
 * - nenhum dos dois com dono: nada muda.
 */

function conversation(overrides: Partial<ConversationSummaryRecord>): ConversationSummaryRecord {
  return {
    id: "conv-1",
    teamId: "team-1",
    connectionId: "conn-1",
    leadId: null,
    sdrProfileId: null,
    closerProfileId: null,
    responsibleProfileId: null,
    contactPhone: "5511988887777",
    contactJid: null,
    contactName: "Maria Cliente",
    contactAvatarUrl: "https://example.test/avatar.png",
    lastMessagePreview: null,
    lastMessageAt: null,
    unreadCount: 0,
    createdAt: new Date("2026-12-09T12:00:00Z"),
    updatedAt: new Date("2026-12-09T12:00:00Z"),
    lead: null,
    leadLinks: [],
    sdr: null,
    closer: null,
    responsible: null,
    ...overrides,
  } as unknown as ConversationSummaryRecord
}

function lead(overrides: Partial<TeamLeadForWhatsApp>): TeamLeadForWhatsApp {
  return {
    id: "lead-1",
    teamId: "team-1",
    name: "Lead",
    phone: "5511988887777",
    status: null,
    assignedTo: null,
    closerId: null,
    ...overrides,
  } as TeamLeadForWhatsApp
}

const MANAGER = {
  supabaseId: "supa-m",
  teamId: "team-1",
  profileId: "manager-1",
  isMaster: false,
  canManageTeamWhatsApp: true,
  teamMember: { role: "manager", functions: [] },
} as unknown as TeamAccess

function setup(conv: ConversationSummaryRecord, target: TeamLeadForWhatsApp) {
  const updateConversationLeadLink = mock(async (_input: Record<string, unknown>) => conv)
  const repo = {
    findConversationById: mock(async () => conv),
    findTeamLeadById: mock(async () => target),
    findConnectionByTeamId: mock(async () => null),
    updateConversationLeadLink,
  } as unknown as IWhatsAppStudioRepository
  const featureAccessService = {
    hasTeamFeatureAccess: mock(async () => true),
  } as unknown as IFeatureAccessService
  const useCase = new LinkConversationLeadUseCase(
    repo,
    {} as IDApiWhatsAppProvider,
    featureAccessService,
  )
  return { useCase, updateConversationLeadLink }
}

describe("LinkConversationLeadUseCase — donos ao atrelar", () => {
  it("lead com dono: a conversa adota SDR e CLOSER do lead, sem alterar o lead", async () => {
    const { useCase, updateConversationLeadLink } = setup(
      conversation({ sdrProfileId: "sdr-chat", closerProfileId: "closer-chat" }),
      lead({ assignedTo: "sdr-lead", closerId: null }),
    )

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      leadId: "lead-1",
    })

    expect(result.status).toBe(200)
    expect(updateConversationLeadLink).toHaveBeenCalledWith(
      expect.objectContaining({ sdrProfileId: "sdr-lead", closerProfileId: null }),
    )
    const input = updateConversationLeadLink.mock.calls[0]?.[0] as Record<string, unknown>
    expect(input.leadOwners).toBeUndefined()
  })

  it("lead sem dono e conversa com dono: o lead recebe SDR e CLOSER da conversa", async () => {
    const { useCase, updateConversationLeadLink } = setup(
      conversation({ sdrProfileId: "sdr-chat", closerProfileId: "closer-chat" }),
      lead({ assignedTo: null, closerId: null }),
    )

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      leadId: "lead-1",
    })

    expect(result.status).toBe(200)
    expect(updateConversationLeadLink).toHaveBeenCalledWith(
      expect.objectContaining({
        leadOwners: {
          leadId: "lead-1",
          assignedTo: "sdr-chat",
          closerId: "closer-chat",
          audit: { actorProfileId: "manager-1", source: "app" },
        },
      }),
    )
    const input = updateConversationLeadLink.mock.calls[0]?.[0] as Record<string, unknown>
    expect(input.sdrProfileId).toBeUndefined()
    expect(input.closerProfileId).toBeUndefined()
  })

  it("sem dono de nenhum dos dois lados: nenhuma gravação de dono", async () => {
    const { useCase, updateConversationLeadLink } = setup(
      conversation({}),
      lead({ assignedTo: null, closerId: null }),
    )

    await useCase.execute({ access: MANAGER, conversationId: "conv-1", leadId: "lead-1" })

    const input = updateConversationLeadLink.mock.calls[0]?.[0] as Record<string, unknown>
    expect(input.leadOwners).toBeUndefined()
    expect(input.sdrProfileId).toBeUndefined()
    expect(input.closerProfileId).toBeUndefined()
  })
})
