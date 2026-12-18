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
import { toConversationDto } from "./whatsappStudioUseCaseHelpers"

/**
 * Vínculo N:N: a conversa tem um lead principal (`leadId`) e pode ter outros leads do mesmo
 * contato em etapas diferentes (`leadLinks`). Atrelar outro lead só acrescenta.
 */

const linkedLead = (id: string) => ({
  lead: { id, name: `Lead ${id}`, status: null, phone: "5511988887777" },
})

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

const target = (id: string) =>
  ({
    id,
    teamId: "team-1",
    name: `Lead ${id}`,
    phone: "5511988887777",
    status: "new",
    assignedTo: null,
    closerId: null,
  }) as unknown as TeamLeadForWhatsApp

const MANAGER = {
  supabaseId: "supa-m",
  teamId: "team-1",
  profileId: "manager-1",
  isMaster: false,
  canManageTeamWhatsApp: true,
  teamMember: { role: "manager", functions: [] },
} as unknown as TeamAccess

function setup(conv: ConversationSummaryRecord, lead: TeamLeadForWhatsApp | null) {
  const addConversationLeadLink = mock(async () => conv)
  const unlinkConversationLead = mock(async () => conv)
  const updateConversationLeadLink = mock(async () => conv)
  const repo = {
    findConversationById: mock(async () => conv),
    findTeamLeadById: mock(async () => lead),
    findConnectionByTeamId: mock(async () => null),
    addConversationLeadLink,
    unlinkConversationLead,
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
  return { useCase, addConversationLeadLink, unlinkConversationLead, updateConversationLeadLink }
}

describe("LinkConversationLeadUseCase — vários leads por conversa", () => {
  it("acrescenta um lead secundário sem trocar o principal nem os donos", async () => {
    const { useCase, addConversationLeadLink, updateConversationLeadLink } = setup(
      conversation({ leadId: "lead-a", leadLinks: [linkedLead("lead-a")] }),
      target("lead-b"),
    )

    const result = await useCase.execute({ access: MANAGER, conversationId: "conv-1", leadId: "lead-b" })

    expect(result.status).toBe(200)
    expect(addConversationLeadLink).toHaveBeenCalledWith({
      conversationId: "conv-1",
      teamId: "team-1",
      leadId: "lead-b",
    })
    expect(updateConversationLeadLink).not.toHaveBeenCalled()
  })

  it("não grava nada quando o lead já está vinculado", async () => {
    const { useCase, addConversationLeadLink, updateConversationLeadLink } = setup(
      conversation({ leadId: "lead-a", leadLinks: [linkedLead("lead-a")] }),
      target("lead-a"),
    )

    const result = await useCase.execute({ access: MANAGER, conversationId: "conv-1", leadId: "lead-a" })

    expect(result.status).toBe(200)
    expect(addConversationLeadLink).not.toHaveBeenCalled()
    expect(updateConversationLeadLink).not.toHaveBeenCalled()
  })

  it("recusa desvincular um lead que não está atrelado à conversa", async () => {
    const { useCase, unlinkConversationLead } = setup(
      conversation({ leadId: "lead-a", leadLinks: [linkedLead("lead-a")] }),
      null,
    )

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      leadId: "lead-z",
      action: "unlink",
    })

    expect(result.status).toBe(404)
    expect(unlinkConversationLead).not.toHaveBeenCalled()
  })

  it("desvincula só o lead informado e delega a promoção do principal ao repositório", async () => {
    const { useCase, unlinkConversationLead } = setup(
      conversation({ leadId: "lead-a", leadLinks: [linkedLead("lead-a"), linkedLead("lead-b")] }),
      null,
    )

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      leadId: "lead-a",
      action: "unlink",
    })

    expect(result.status).toBe(200)
    expect(unlinkConversationLead).toHaveBeenCalledWith({ conversationId: "conv-1", leadId: "lead-a" })
  })

  it("leadId null remove todos os vínculos da conversa", async () => {
    const { useCase, updateConversationLeadLink } = setup(
      conversation({ leadId: "lead-a", leadLinks: [linkedLead("lead-a")] }),
      null,
    )

    const result = await useCase.execute({ access: MANAGER, conversationId: "conv-1", leadId: null })

    expect(result.status).toBe(200)
    expect(updateConversationLeadLink).toHaveBeenCalledWith({
      conversationId: "conv-1",
      teamId: "team-1",
      leadId: null,
    })
  })
})

const OPERATOR_WITHOUT_LEADS = {
  ...MANAGER,
  profileId: "op-1",
  teamMember: { role: "operator", functions: [] },
  canManageTeamWhatsApp: false,
  isMaster: false,
} as unknown as TeamAccess

describe("vínculos de lead: visibilidade e permissão", () => {
  it("quem não tem acesso a leads não consegue desvincular", async () => {
    const { useCase, unlinkConversationLead } = setup(
      conversation({ leadId: "lead-a", leadLinks: [linkedLead("lead-a")] }),
      null,
    )

    const result = await useCase.execute({
      access: OPERATOR_WITHOUT_LEADS,
      conversationId: "conv-1",
      leadId: "lead-a",
      action: "unlink",
    })

    expect(result.status).toBe(403)
    expect(unlinkConversationLead).not.toHaveBeenCalled()
  })

  it("quem não tem acesso a leads não consegue remover todos os vínculos (leadId null)", async () => {
    const { useCase, updateConversationLeadLink } = setup(
      conversation({ leadId: "lead-a", leadLinks: [linkedLead("lead-a")] }),
      null,
    )

    const result = await useCase.execute({
      access: OPERATOR_WITHOUT_LEADS,
      conversationId: "conv-1",
      leadId: null,
    })

    expect(result.status).toBe(403)
    expect(updateConversationLeadLink).not.toHaveBeenCalled()
  })

  it("DTO oculta nome e telefone dos leads para quem não tem acesso, mantendo id e status", () => {
    const dto = toConversationDto(
      conversation({ leadId: "lead-a", leadLinks: [linkedLead("lead-a")] }),
      OPERATOR_WITHOUT_LEADS,
    )

    expect(dto.leads).toEqual([{ id: "lead-a", name: "Lead restrito", status: null, phone: null }])
  })

  it("DTO mostra nome e telefone para quem tem acesso a leads", () => {
    const dto = toConversationDto(
      conversation({ leadId: "lead-a", leadLinks: [linkedLead("lead-a")] }),
      MANAGER,
    )

    expect(dto.leads[0]).toEqual({ id: "lead-a", name: "Lead lead-a", status: null, phone: "5511988887777" })
  })
})
