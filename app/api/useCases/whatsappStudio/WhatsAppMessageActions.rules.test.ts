import { describe, expect, it, mock } from "bun:test"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type {
  IWhatsAppStudioRepository,
  WhatsAppStudioMessageActionRecord,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import { EditMessageUseCase } from "./EditMessageUseCase"
import { DeleteMessageUseCase } from "./DeleteMessageUseCase"

/**
 * Complementa WhatsAppMessageActions.test.ts com as bordas de cada regra no caso de uso:
 * add-on do WhatsApp, exatamente 15 min, mensagem recebida e mensagem já apagada.
 */

const SENT_AT = new Date("2026-12-15T12:00:00Z")
const AUTHOR: TeamAccess = {
  supabaseId: "supa-a",
  teamId: "team-1",
  profileId: "author",
  profileEmail: "autor@test.com",
  profileName: "Autor",
  isMaster: false,
  managerId: "master-1",
  canCreateAccountUsers: false,
  canManageAccountTeams: false,
  canTransferAccountLeads: false,
  canViewAllTeams: false,
  canManageTeamWhatsApp: false,
  userTimezone: "America/Sao_Paulo",
  teamMember: { role: "operator", functions: ["SDR"] },
} as unknown as TeamAccess

function message(overrides: Partial<WhatsAppStudioMessageActionRecord> = {}) {
  return {
    id: "msg-1",
    conversationId: "conv-1",
    direction: "outbound",
    type: "text",
    sentByProfileId: "author",
    deletedAt: null,
    timestamp: SENT_AT,
    externalMessageId: "ext-1",
    conversation: {
      contactPhone: "5511988887777",
      contactJid: "5511988887777@s.whatsapp.net",
      connection: { sessionId: "team-team-1" },
    },
    ...overrides,
  } as WhatsAppStudioMessageActionRecord
}

function makeRepo(record: WhatsAppStudioMessageActionRecord | null) {
  return {
    findMessageForAction: mock(async () => record),
    findConversationById: mock(async () => ({ id: "conv-1", sdrProfileId: "author", closerProfileId: null })),
    findConnectionByTeamId: mock(async () => ({
      sessionId: "team-team-1",
      isEnabled: true,
      status: "connected",
    })),
    updateMessageContent: mock(async () => {}),
    markMessageDeleted: mock(async () => {}),
  }
}

function features(hasAccess: boolean): IFeatureAccessService {
  return { hasTeamFeatureAccess: mock(async () => hasAccess) } as unknown as IFeatureAccessService
}

function provider(): Pick<IDApiWhatsAppProvider, "editMessage" | "deleteMessage"> {
  return {
    editMessage: mock(async () => {}),
    deleteMessage: mock(async () => {}),
  }
}

const noopBroadcast = mock(async () => {}) as never

describe("EditMessageUseCase — regras de borda", () => {
  it("sem add-on do WhatsApp, nega antes de achar a mensagem ou tocar no provider", async () => {
    const repo = makeRepo(message())
    const p = provider()
    const useCase = new EditMessageUseCase(
      repo as unknown as IWhatsAppStudioRepository,
      p as IDApiWhatsAppProvider,
      noopBroadcast,
      features(false),
    )

    const result = await useCase.execute({ access: AUTHOR, messageId: "msg-1", text: "novo", now: SENT_AT })

    expect(result.status).toBe(403)
    expect(repo.findMessageForAction).not.toHaveBeenCalled()
    expect(p.editMessage).not.toHaveBeenCalled()
  })

  it("exatamente 15 min depois ainda edita (200) e chama o provider", async () => {
    const repo = makeRepo(message())
    const p = provider()
    const useCase = new EditMessageUseCase(
      repo as unknown as IWhatsAppStudioRepository,
      p as IDApiWhatsAppProvider,
      noopBroadcast,
      features(true),
    )

    const result = await useCase.execute({
      access: AUTHOR,
      messageId: "msg-1",
      text: "novo",
      now: new Date(SENT_AT.getTime() + 15 * 60 * 1000),
    })

    expect(result.status).toBe(200)
    expect(p.editMessage).toHaveBeenCalledTimes(1)
  })

  it("mensagem recebida não edita: 409 e sem provider, mesmo para o próprio ator", async () => {
    const repo = makeRepo(message({ direction: "inbound" }))
    const p = provider()
    const useCase = new EditMessageUseCase(
      repo as unknown as IWhatsAppStudioRepository,
      p as IDApiWhatsAppProvider,
      noopBroadcast,
      features(true),
    )

    const result = await useCase.execute({ access: AUTHOR, messageId: "msg-1", text: "novo", now: SENT_AT })

    expect(result.status).toBe(409)
    expect(p.editMessage).not.toHaveBeenCalled()
    expect(repo.updateMessageContent).not.toHaveBeenCalled()
  })

  it("mensagem já apagada não edita: 409", async () => {
    const repo = makeRepo(message({ deletedAt: SENT_AT }))
    const p = provider()
    const useCase = new EditMessageUseCase(
      repo as unknown as IWhatsAppStudioRepository,
      p as IDApiWhatsAppProvider,
      noopBroadcast,
      features(true),
    )

    const result = await useCase.execute({ access: AUTHOR, messageId: "msg-1", text: "novo", now: SENT_AT })

    expect(result.status).toBe(409)
    expect(p.editMessage).not.toHaveBeenCalled()
  })
})

describe("DeleteMessageUseCase — regras de borda", () => {
  it("sem add-on do WhatsApp, nega antes de tocar no provider", async () => {
    const repo = makeRepo(message())
    const p = provider()
    const useCase = new DeleteMessageUseCase(
      repo as unknown as IWhatsAppStudioRepository,
      p as IDApiWhatsAppProvider,
      noopBroadcast,
      features(false),
    )

    const result = await useCase.execute({ access: AUTHOR, messageId: "msg-1", now: SENT_AT })

    expect(result.status).toBe(403)
    expect(p.deleteMessage).not.toHaveBeenCalled()
    expect(repo.markMessageDeleted).not.toHaveBeenCalled()
  })

  it("mensagem recebida não apaga, nem para master: 403", async () => {
    const repo = makeRepo(message({ direction: "inbound" }))
    const p = provider()
    const useCase = new DeleteMessageUseCase(
      repo as unknown as IWhatsAppStudioRepository,
      p as IDApiWhatsAppProvider,
      noopBroadcast,
      features(true),
    )
    const masterAccess = { ...AUTHOR, isMaster: true, teamMember: { role: "manager", functions: [] } } as TeamAccess

    const result = await useCase.execute({ access: masterAccess, messageId: "msg-1", now: SENT_AT })

    expect(result.status).toBe(403)
    expect(p.deleteMessage).not.toHaveBeenCalled()
    expect(repo.markMessageDeleted).not.toHaveBeenCalled()
  })

  it("mensagem já apagada não apaga de novo, nem para gestor", async () => {
    const repo = makeRepo(message({ deletedAt: SENT_AT }))
    const p = provider()
    const useCase = new DeleteMessageUseCase(
      repo as unknown as IWhatsAppStudioRepository,
      p as IDApiWhatsAppProvider,
      noopBroadcast,
      features(true),
    )
    const managerAccess = { ...AUTHOR, profileId: "mgr", teamMember: { role: "manager", functions: [] } } as TeamAccess

    const result = await useCase.execute({ access: managerAccess, messageId: "msg-1", now: SENT_AT })

    expect(result.status).toBe(403)
    expect(p.deleteMessage).not.toHaveBeenCalled()
  })

  it("mensagem sem externalMessageId apaga só localmente, sem provider", async () => {
    const repo = makeRepo(message({ externalMessageId: null }))
    const p = provider()
    const useCase = new DeleteMessageUseCase(
      repo as unknown as IWhatsAppStudioRepository,
      p as IDApiWhatsAppProvider,
      noopBroadcast,
      features(true),
    )

    const result = await useCase.execute({ access: AUTHOR, messageId: "msg-1", now: SENT_AT })

    expect(result.status).toBe(200)
    expect(p.deleteMessage).not.toHaveBeenCalled()
    expect(repo.markMessageDeleted).toHaveBeenCalledTimes(1)
  })
})
