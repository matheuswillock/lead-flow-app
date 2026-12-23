import { describe, expect, it, mock } from "bun:test"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type {
  ConversationSummaryRecord,
  IWhatsAppStudioRepository,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { AssignConversationUseCase } from "./AssignConversationUseCase"

/**
 * Atribuição com lead vinculado: SDR e CLOSER da conversa são gravados também no lead
 * (`assignedTo` e `closerId`). O Responsável da conversa nunca vai para o lead.
 */

function conversation(leadId: string | null): ConversationSummaryRecord {
  return {
    id: "conv-1",
    teamId: "team-1",
    connectionId: "conn-1",
    leadId,
    sdrProfileId: null,
    closerProfileId: null,
    responsibleProfileId: null,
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
}

const MANAGER = {
  supabaseId: "supa-m",
  teamId: "team-1",
  profileId: "manager-1",
  profileEmail: "gestor@test.com",
  profileName: "Gestor",
  isMaster: false,
  managerId: "master-1",
  canManageTeamWhatsApp: true,
  userTimezone: "America/Sao_Paulo",
  teamMember: { role: "manager", functions: [] },
} as unknown as TeamAccess

const OPERATOR_SDR = {
  ...MANAGER,
  profileId: "op-sdr",
  canManageTeamWhatsApp: false,
  teamMember: { role: "operator", functions: ["SDR"] },
} as unknown as TeamAccess

function featureAccess(): IFeatureAccessService {
  return { hasTeamFeatureAccess: mock(async () => true) } as unknown as IFeatureAccessService
}

function repoFor(record: ConversationSummaryRecord) {
  const updateConversationAssignment = mock(async (_input: Record<string, unknown>) => record)
  const repo = {
    findConversationById: mock(async () => record),
    updateConversationAssignment,
    findTeamMemberFunctions: mock(async () => ["SDR", "CLOSER"]),
  } as unknown as IWhatsAppStudioRepository
  return { repo, updateConversationAssignment }
}

describe("AssignConversationUseCase — espelhamento no lead", () => {
  it("com lead vinculado, grava SDR em assignedTo e CLOSER em closerId do lead", async () => {
    const { repo, updateConversationAssignment } = repoFor(conversation("lead-1"))
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      sdrProfileId: "sdr-1",
      closerProfileId: "closer-1",
    })

    expect(result.status).toBe(200)
    expect(updateConversationAssignment).toHaveBeenCalledWith(
      expect.objectContaining({
        leadOwners: {
          leadId: "lead-1",
          assignedTo: "sdr-1",
          closerId: "closer-1",
          audit: { actorProfileId: "manager-1", source: "app" },
        },
      }),
    )
  })

  it("sem lead vinculado, não envia nenhuma escrita de lead", async () => {
    const { repo, updateConversationAssignment } = repoFor(conversation(null))
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    const result = await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      sdrProfileId: "sdr-1",
      closerProfileId: "closer-1",
    })

    expect(result.status).toBe(200)
    const input = updateConversationAssignment.mock.calls[0]?.[0] as Record<string, unknown>
    expect(input.leadOwners).toBeUndefined()
  })

  it("o responsável da conversa nunca é gravado no lead", async () => {
    const { repo, updateConversationAssignment } = repoFor(conversation("lead-1"))
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    await useCase.execute({
      access: MANAGER,
      conversationId: "conv-1",
      sdrProfileId: "sdr-1",
      responsibleProfileId: "sdr-1",
    })

    const input = updateConversationAssignment.mock.calls[0]?.[0] as {
      leadOwners?: Record<string, unknown>
    }
    expect(input.leadOwners).toEqual({
      leadId: "lead-1",
      assignedTo: "sdr-1",
      audit: { actorProfileId: "manager-1", source: "app" },
    })
    expect(input.leadOwners).not.toHaveProperty("responsibleProfileId")
    expect(input.leadOwners).not.toHaveProperty("closerId")
  })

  it("`null` limpa o dono no lead e um campo omitido não altera o lead", async () => {
    const { repo, updateConversationAssignment } = repoFor(conversation("lead-1"))
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    await useCase.execute({ access: MANAGER, conversationId: "conv-1", closerProfileId: null })

    const input = updateConversationAssignment.mock.calls[0]?.[0] as {
      leadOwners?: Record<string, unknown>
    }
    expect(input.leadOwners).toEqual({
      leadId: "lead-1",
      closerId: null,
      audit: { actorProfileId: "manager-1", source: "app" },
    })
    expect(input.leadOwners).not.toHaveProperty("assignedTo")
  })

  it("operador que assume a conversação sem lead vinculado grava o próprio SDR no lead", async () => {
    const { repo, updateConversationAssignment } = repoFor(conversation("lead-1"))
    const useCase = new AssignConversationUseCase(repo, featureAccess())

    const result = await useCase.execute({ access: OPERATOR_SDR, conversationId: "conv-1" })

    expect(result.status).toBe(200)
    expect(updateConversationAssignment).toHaveBeenCalledWith(
      expect.objectContaining({
        leadOwners: {
          leadId: "lead-1",
          assignedTo: "op-sdr",
          audit: { actorProfileId: "op-sdr", source: "app" },
        },
      }),
    )
  })
})
