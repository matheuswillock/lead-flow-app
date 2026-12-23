import { describe, expect, it, mock } from "bun:test"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type {
  ConversationSummaryRecord,
  IWhatsAppStudioRepository,
  TeamWhatsAppConnectionRecord,
  WhatsAppStudioMessageActionRecord,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import { SendMessageUseCase } from "./SendMessageUseCase"

const MASTER: TeamAccess = {
  supabaseId: "supa-1",
  teamId: "team-1",
  profileId: "profile-1",
  profileEmail: "user@test.com",
  profileName: "Usuário Teste",
  isMaster: true,
  managerId: "master-1",
  canCreateAccountUsers: false,
  canManageAccountTeams: false,
  canTransferAccountLeads: false,
  canViewAllTeams: false,
  canManageTeamWhatsApp: true,
  userTimezone: "America/Sao_Paulo",
  teamMember: { role: "manager", functions: [] },
} as TeamAccess

const CONNECTION: TeamWhatsAppConnectionRecord = {
  id: "conn-1",
  teamId: "team-1",
  sessionId: "team-team-1",
  webhookToken: "wh-token-1",
  status: "connected",
  isEnabled: true,
  phoneNumber: "5511999999999",
  displayName: "Corretor Studio",
  qrCode: null,
  qrCodeImage: null,
  connectedAt: new Date("2026-12-09T12:00:00Z"),
  disconnectedReason: null,
  createdByProfileId: "master-1",
  createdAt: new Date("2026-12-09T12:00:00Z"),
  updatedAt: new Date("2026-12-09T12:00:00Z"),
}

function makeConversation(
  overrides: Partial<ConversationSummaryRecord> = {},
): ConversationSummaryRecord {
  return {
    id: "conv-1",
    teamId: "team-1",
    connectionId: "conn-1",
    leadId: null,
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
    ...overrides,
  } as ConversationSummaryRecord
}

function makeTarget(
  overrides: Partial<WhatsAppStudioMessageActionRecord> = {},
): WhatsAppStudioMessageActionRecord {
  return {
    id: "msg-target-1",
    conversationId: "conv-1",
    direction: "inbound",
    type: "text",
    content: "Quero saber o preço",
    sentByProfileId: null,
    deletedAt: null,
    timestamp: new Date("2026-12-09T12:01:00Z"),
    externalMessageId: "EXT-TARGET-1",
    conversation: {
      contactPhone: "5511988887777",
      contactJid: "5511988887777@s.whatsapp.net",
      connection: { sessionId: "team-team-1" },
    },
    ...overrides,
  } as WhatsAppStudioMessageActionRecord
}

function makeFeatureAccess(): IFeatureAccessService {
  return { hasTeamFeatureAccess: mock(async () => true) } as unknown as IFeatureAccessService
}

function makeProvider() {
  return {
    sendText: mock(async () => ({ messageId: "EXT-NEW-1", status: "sent" })),
    sendImage: mock(async () => ({ messageId: "EXT-NEW-IMG", status: "sent" })),
    sendAudio: mock(async () => ({ messageId: "EXT-NEW-AUD", status: "sent" })),
    sendVideo: mock(async () => ({ messageId: "EXT-NEW-VID", status: "sent" })),
    sendDocument: mock(async () => ({ messageId: "EXT-NEW-DOC", status: "sent" })),
  }
}

function makeRepository(options: {
  conversation?: ConversationSummaryRecord
  target?: WhatsAppStudioMessageActionRecord | null
}) {
  const insertMessageIdempotent = mock(async () => ({ created: true, id: "msg-new-1" }))
  const repo = {
    findConversationById: mock(async () => options.conversation ?? makeConversation()),
    findConnectionByTeamId: mock(async () => CONNECTION),
    findMessageForAction: mock(async () =>
      options.target === undefined ? makeTarget() : options.target,
    ),
    insertMessageIdempotent,
    updateConversationAfterOutboundMessage: mock(async () => {}),
  }
  return { repo: repo as unknown as IWhatsAppStudioRepository, insertMessageIdempotent }
}

function makeUseCase(
  repo: IWhatsAppStudioRepository,
  provider: ReturnType<typeof makeProvider>,
) {
  return new SendMessageUseCase(
    repo,
    provider as unknown as IDApiWhatsAppProvider,
    makeFeatureAccess(),
    undefined,
    undefined,
    mock(async () => {}),
  )
}

describe("SendMessageUseCase reply (replyToMessageId)", () => {
  it("quotes an inbound message of the same conversation using the contact JID", async () => {
    const provider = makeProvider()
    const { repo, insertMessageIdempotent } = makeRepository({})

    const result = await makeUseCase(repo, provider).sendMessage({
      access: MASTER,
      conversationId: "conv-1",
      type: "text",
      content: "Claro, segue",
      replyToMessageId: "msg-target-1",
    })

    expect(result.status).toBe(201)
    expect(provider.sendText).toHaveBeenCalledWith({
      sessionId: "team-team-1",
      to: "5511988887777",
      text: "Claro, segue",
      quoted: {
        externalMessageId: "EXT-TARGET-1",
        participantJid: "5511988887777@s.whatsapp.net",
        remoteJid: "5511988887777@s.whatsapp.net",
        text: "Quero saber o preço",
      },
    })
    expect(insertMessageIdempotent).toHaveBeenCalledWith(
      expect.objectContaining({ quotedMessageId: "msg-target-1" }),
    )
  })

  it("quotes an outbound message with the connected WhatsApp number as participant", async () => {
    const provider = makeProvider()
    const { repo } = makeRepository({
      target: makeTarget({ direction: "outbound", sentByProfileId: "profile-1" }),
    })

    await makeUseCase(repo, provider).sendMessage({
      access: MASTER,
      conversationId: "conv-1",
      type: "text",
      content: "Pode crer",
      replyToMessageId: "msg-target-1",
    })

    expect(provider.sendText).toHaveBeenCalledWith(
      expect.objectContaining({
        quoted: expect.objectContaining({ participantJid: "5511999999999@s.whatsapp.net" }),
      }),
    )
  })

  it("derives the remote JID from the phone when the conversation has no JID", async () => {
    const provider = makeProvider()
    const { repo } = makeRepository({
      conversation: makeConversation({ contactJid: null, contactPhone: "+55 (11) 98888-7777" }),
    })

    await makeUseCase(repo, provider).sendMessage({
      access: MASTER,
      conversationId: "conv-1",
      type: "text",
      content: "Oi",
      replyToMessageId: "msg-target-1",
    })

    expect(provider.sendText).toHaveBeenCalledWith(
      expect.objectContaining({
        quoted: expect.objectContaining({
          remoteJid: "5511988887777@s.whatsapp.net",
          participantJid: "5511988887777@s.whatsapp.net",
        }),
      }),
    )
  })

  it("quotes media replies through the media provider method", async () => {
    const provider = makeProvider()
    const { repo } = makeRepository({})

    await makeUseCase(repo, provider).sendMessage({
      access: MASTER,
      conversationId: "conv-1",
      type: "image",
      mediaUrl: "https://cdn.example.com/foto.jpg",
      replyToMessageId: "msg-target-1",
    })

    expect(provider.sendImage).toHaveBeenCalledWith(
      expect.objectContaining({
        quoted: expect.objectContaining({ externalMessageId: "EXT-TARGET-1" }),
      }),
    )
  })

  it("rejects a message from another conversation with 400 and sends nothing", async () => {
    const provider = makeProvider()
    const { repo, insertMessageIdempotent } = makeRepository({
      target: makeTarget({ conversationId: "conv-OTHER" }),
    })

    const result = await makeUseCase(repo, provider).sendMessage({
      access: MASTER,
      conversationId: "conv-1",
      type: "text",
      content: "Oi",
      replyToMessageId: "msg-target-1",
    })

    expect(result.status).toBe(400)
    expect(result.output.errorMessages).toEqual(["A mensagem citada não pertence a esta conversa"])
    expect(provider.sendText).not.toHaveBeenCalled()
    expect(insertMessageIdempotent).not.toHaveBeenCalled()
  })

  it("rejects an unknown quoted message with 400", async () => {
    const provider = makeProvider()
    const { repo } = makeRepository({ target: null })

    const result = await makeUseCase(repo, provider).sendMessage({
      access: MASTER,
      conversationId: "conv-1",
      type: "text",
      content: "Oi",
      replyToMessageId: "msg-missing",
    })

    expect(result.status).toBe(400)
    expect(provider.sendText).not.toHaveBeenCalled()
  })

  it("rejects quoting a message that WhatsApp never acknowledged (no external id)", async () => {
    const provider = makeProvider()
    const { repo } = makeRepository({ target: makeTarget({ externalMessageId: null }) })

    const result = await makeUseCase(repo, provider).sendMessage({
      access: MASTER,
      conversationId: "conv-1",
      type: "text",
      content: "Oi",
      replyToMessageId: "msg-target-1",
    })

    expect(result.status).toBe(400)
    expect(provider.sendText).not.toHaveBeenCalled()
  })

  it("sends a plain message without quoting when replyToMessageId is absent", async () => {
    const provider = makeProvider()
    const { repo, insertMessageIdempotent } = makeRepository({})

    await makeUseCase(repo, provider).sendMessage({
      access: MASTER,
      conversationId: "conv-1",
      type: "text",
      content: "Oi",
    })

    expect(repo.findMessageForAction).not.toHaveBeenCalled()
    expect(provider.sendText).toHaveBeenCalledWith(
      expect.objectContaining({ quoted: undefined }),
    )
    expect(insertMessageIdempotent).toHaveBeenCalledWith(
      expect.objectContaining({ quotedMessageId: null }),
    )
  })
})
