import { describe, expect, it, mock } from "bun:test"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type {
  ConversationSummaryRecord,
  IWhatsAppStudioRepository,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { AssignConversationUseCase } from "./AssignConversationUseCase"

/**
 * Regras de atribuição do WhatsApp Studio:
 * - responsável (`responsibleProfileId`) só pode ser definido por quem tem visão total (gestor/master);
 * - SDR exige a função SDR do membro escolhido; CLOSER exige a função CLOSER;
 * - `null` remove o vínculo, sem consultar funções;
 * - o responsável precisa pertencer ao time.
 */

const CONVERSATION: ConversationSummaryRecord = {
  id: "conv-1",
  teamId: "team-1",
  connectionId: "conn-1",
  leadId: null,
  sdrProfileId: null,
  closerProfileId: null,
  contactPhone: "5511988887777",
  contactJid: "5511988887777@s.whatsapp.net",
  contactName: "Maria Cliente",
  contactAvatarUrl: null,
  lastMessagePreview: "Olá",
  lastMessageAt: new Date("2026-12-09T12:05:00Z"),
  unreadCount: 0,
  createdAt: new Date("2026-12-09T12:00:00Z"),
  updatedAt: new Date("2026-12-09T12:05:00Z"),
  lead: null,
  leadLinks: [],
  sdr: null,
  closer: null,
  responsible: null,
} as unknown as ConversationSummaryRecord

const MANAGER = {
  supabaseId: "supa-m",
  teamId: "team-1",
  profileId: "manager-1",
  profileEmail: "gestor@test.com",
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
} as unknown as TeamAccess

const OPERATOR = {
  ...MANAGER,
  profileId: "op-1",
  isMaster: false,
  canManageTeamWhatsApp: false,
  teamMember: { role: "operator", functions: ["SDR"] },
} as unknown as TeamAccess

function featureAccess(): IFeatureAccessService {
  return { hasTeamFeatureAccess: mock(async () => true) } as unknown as IFeatureAccessService
}

function repoWithMemberships(memberships: Record<string, string[] | null>) {
  const updateConversationAssignment = mock(async () => CONVERSATION)
  const findTeamMemberFunctions = mock(async (_teamId: string, profileId: string) =>
    profileId in memberships ? memberships[profileId] : null,
  )
  const repo = {
    findConversationById: mock(async () => CONVERSATION),
    updateConversationAssignment,
    findTeamMemberFunctions,
  } as unknown as IWhatsAppStudioRepository
  return { repo, updateConversationAssignment, findTeamMemberFunctions }
}

describe("AssignConversationUseCase — responsável", () => {
  it("gestor define responsável de qualquer função do time e repassa ao repositório", async () => {
    const { repo, updateConversationAssignment } = repoWithMemberships({
      "op-plain": [],
    })
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      responsibleProfileId: "op-plain",
    })

    expect(result.status).toBe(200)
    expect(updateConversationAssignment).toHaveBeenCalledWith(
      expect.objectContaining({ responsibleProfileId: "op-plain" }),
    )
  })

  it("operador não define responsável: 403 e nada é gravado", async () => {
    const { repo, updateConversationAssignment } = repoWithMemberships({ "op-1": ["SDR"] })
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    const result = await useCase.execute({
      access: OPERATOR,
      conversationId: "conv-1",
      responsibleProfileId: "op-1",
    })

    expect(result.status).toBe(403)
    expect(result.output.errorMessages[0]).toContain("Só gestores")
    expect(updateConversationAssignment).not.toHaveBeenCalled()
  })

  it("responsável que não pertence ao time: 400", async () => {
    const { repo, updateConversationAssignment } = repoWithMemberships({})
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      responsibleProfileId: "stranger",
    })

    expect(result.status).toBe(400)
    expect(updateConversationAssignment).not.toHaveBeenCalled()
  })
})

describe("AssignConversationUseCase — função do campo SDR/CLOSER", () => {
  it("SDR exige função SDR: CLOSER-only em sdrProfileId é recusado", async () => {
    const { repo, updateConversationAssignment } = repoWithMemberships({
      "closer-only": ["CLOSER"],
    })
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      sdrProfileId: "closer-only",
    })

    expect(result.status).toBe(400)
    expect(result.output.errorMessages[0]).toContain("função SDR")
    expect(updateConversationAssignment).not.toHaveBeenCalled()
  })

  it("CLOSER exige função CLOSER: SDR-only em closerProfileId é recusado", async () => {
    const { repo, updateConversationAssignment } = repoWithMemberships({
      "sdr-only": ["SDR"],
    })
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      closerProfileId: "sdr-only",
    })

    expect(result.status).toBe(400)
    expect(result.output.errorMessages[0]).toContain("função CLOSER")
    expect(updateConversationAssignment).not.toHaveBeenCalled()
  })

  it("aceita SDR com função SDR e CLOSER com função CLOSER no mesmo pedido", async () => {
    const { repo, updateConversationAssignment } = repoWithMemberships({
      "sdr-1": ["SDR"],
      "closer-1": ["CLOSER"],
    })
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      sdrProfileId: "sdr-1",
      closerProfileId: "closer-1",
    })

    expect(result.status).toBe(200)
    expect(updateConversationAssignment).toHaveBeenCalledWith(
      expect.objectContaining({ sdrProfileId: "sdr-1", closerProfileId: "closer-1" }),
    )
  })
})

describe("AssignConversationUseCase — null remove o vínculo", () => {
  it("null em sdr, closer e responsável remove os três sem consultar funções", async () => {
    const { repo, updateConversationAssignment, findTeamMemberFunctions } = repoWithMemberships({})
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      sdrProfileId: null,
      closerProfileId: null,
      responsibleProfileId: null,
    })

    expect(result.status).toBe(200)
    expect(findTeamMemberFunctions).not.toHaveBeenCalled()
    expect(updateConversationAssignment).toHaveBeenCalledWith({
      conversationId: "conv-1",
      sdrProfileId: null,
      closerProfileId: null,
      responsibleProfileId: null,
    })
  })
})

describe("AssignConversationUseCase — regras pendentes", () => {
  it.todo(
    "backoffice não define responsável (spec: só gestor). Hoje hasFullWhatsAppConversationVisibility aceita role backoffice e a regra passa",
    () => {},
  )
})
