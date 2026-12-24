import { describe, expect, it, mock } from "bun:test"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type {
  ConversationSummaryRecord,
  IWhatsAppStudioRepository,
  TeamLeadForWhatsApp,
  TeamWhatsAppConnectionRecord,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import { ListConversationsUseCase } from "./ListConversationsUseCase"
import { StartOrGetConversationUseCase } from "./StartOrGetConversationUseCase"
import { SendMessageUseCase } from "./SendMessageUseCase"
import { LinkConversationLeadUseCase } from "./LinkConversationLeadUseCase"
import { AssignConversationUseCase } from "./AssignConversationUseCase"

function makeAccess(overrides: Partial<TeamAccess> = {}): TeamAccess {
  return {
    supabaseId: "supa-1",
    teamId: "team-1",
    profileId: "profile-1",
    profileEmail: "user@test.com",
    profileName: "Usuário Teste",
    isMaster: false,
    managerId: "master-1",
    canCreateAccountUsers: false,
    canManageAccountTeams: false,
    canTransferAccountLeads: false,
    canViewAllTeams: false,
    canManageTeamWhatsApp: false,
    userTimezone: "America/Sao_Paulo",
    teamMember: {
      role: "operator",
      functions: ["SDR"],
    },
    ...overrides,
  }
}

function makeConnection(
  overrides: Partial<TeamWhatsAppConnectionRecord> = {},
): TeamWhatsAppConnectionRecord {
  return {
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
    ...overrides,
  }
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
    contactPhone: "5511988887777",
    contactJid: "5511988887777@s.whatsapp.net",
    contactName: "Maria Cliente",
    contactAvatarUrl: null,
    lastMessagePreview: "Olá",
    lastMessageAt: new Date("2026-12-09T12:05:00Z"),
    unreadCount: 2,
    createdAt: new Date("2026-12-09T12:00:00Z"),
    updatedAt: new Date("2026-12-09T12:05:00Z"),
    lead: null,
    leadLinks: [],
    sdr: null,
    closer: null,
    responsible: null,
    responsibleProfileId: null,
    ...overrides,
  }
}

function makeLead(overrides: Partial<TeamLeadForWhatsApp> = {}): TeamLeadForWhatsApp {
  return {
    id: "lead-1",
    teamId: "team-1",
    name: "Maria Cliente",
    phone: "(11) 98888-7777",
    status: "new_opportunity",
    assignedTo: "sdr-1",
    closerId: "closer-1",
    ...overrides,
  }
}

function makeFeatureAccessService(hasAccess = true): IFeatureAccessService {
  return {
    hasTeamFeatureAccess: mock(async () => hasAccess),
  } as unknown as IFeatureAccessService
}

function makeProviderMock(overrides: Partial<IDApiWhatsAppProvider> = {}): IDApiWhatsAppProvider {
  return {
    createSession: mock(async () => {}),
    reconnectSession: mock(async () => {}),
    getQrCode: mock(async () => ({
      sessionId: "team-team-1",
      status: "qrcode",
      qrCode: null,
      qrCodeImage: null,
      qrCodeUpdatedAt: null,
    })),
    getSession: mock(async () => null),
    disconnectSession: mock(async () => {}),
    getContactAvatar: mock(async () => "https://cdn.example.com/avatar.jpg"),
    getContactProfile: mock(async () => ({}) as never),
    sendText: mock(async () => ({ messageId: "msg-ext-1", status: "sent" })),
    sendImage: mock(async () => ({ messageId: "msg-ext-img", status: "sent" })),
    sendAudio: mock(async () => ({ messageId: "msg-ext-aud", status: "sent" })),
    sendVideo: mock(async () => ({ messageId: "msg-ext-vid", status: "sent" })),
    sendDocument: mock(async () => ({ messageId: "msg-ext-doc", status: "sent" })),
    editMessage: mock(async () => {}),
    deleteMessage: mock(async () => {}),
    ...overrides,
  }
}

function makeRepositoryMock(
  overrides: Partial<IWhatsAppStudioRepository> = {},
): IWhatsAppStudioRepository {
  return {
    getBackofficeDapiConfig: mock(async () => null),
    findTeamsByIds: mock(async () => []),
    findProfilesByIds: mock(async () => []),
    searchProfilesByQuery: mock(async () => []),
    findTeamMasterForWhatsAppNotification: mock(async () => null),
    findMessageForTranscription: mock(async () => null),
    claimMessageTranscriptionPending: mock(async () => false),
    markMessageTranscriptionProcessing: mock(async () => false),
    saveMessageTranscriptionResult: mock(async () => undefined),
    upsertBackofficeDapiConfig: mock(async () => ({
      apiKey: null,
      baseUrl: "https://api.d-api.cloud",
      webhookSecret: null,
      webhookSecretPrevious: null,
      audioRecordingEnabled: false,
      audioRecordingTeamIds: [],
      audioTranscriptionEnabled: false,
      audioTranscriptionTeamIds: [],
      audioTranscriptionUserIds: [],
      whisperBaseUrl: null,
      whisperApiKey: null,
      whisperModel: null,
      whisperTimeoutMs: null,
      updatedAt: null,
    })),
    findActiveWhatsAppAddonProduct: mock(async () => null),
    findConnectionByTeamId: mock(async () => makeConnection()),
    findConnectionByWebhookToken: mock(async () => null),
    upsertConnection: mock(async () => makeConnection()),
    claimDisconnectFromConnected: mock(async () => false),
    updateConnectionBySessionId: mock(async () => makeConnection()),
    findUniqueLeadMatchByPhone: mock(async () => null),
    upsertConversationFromWebhook: mock(async () => ({ id: "conv-1", contactAvatarUrl: null })),
    insertMessageIdempotent: mock(async () => ({ created: true, id: "msg-1" })),
    updateMessageStatusByExternalId: mock(async () => {}),
    updateMessageContentByExternalId: mock(async () => {}),
    markMessageDeletedByExternalId: mock(async () => {}),
    findMessageForAction: mock(async () => null),
    updateMessageContent: mock(async () => {}),
    markMessageDeleted: mock(async () => {}),
    updateConversationAvatar: mock(async () => {}),
    updateMessageMediaUrl: mock(async () => {}),
    listConversations: mock(async () => ({ items: [makeConversation()], nextCursor: null })),
    findConversationById: mock(async () => makeConversation()),
    findConversationByPhone: mock(async () => null),
    findConversationByLeadId: mock(async () => null),
    createConversation: mock(async () => makeConversation()),
    findTeamLeadById: mock(async () => makeLead()),
    listMessages: mock(async () => ({ items: [], nextCursor: null })),
    updateConversationAfterOutboundMessage: mock(async () => {}),
    updateConversationLeadLink: mock(async () => makeConversation({ leadId: "lead-1" })),
    addConversationLeadLink: mock(async () => makeConversation({ leadId: "lead-1" })),
    unlinkConversationLead: mock(async () => makeConversation({ leadId: null })),
    updateConversationAssignment: mock(async () =>
      makeConversation({ sdrProfileId: "profile-1" }),
    ),
    findTeamMemberFunctions: mock(async () => ["SDR", "CLOSER"]),
    markConversationRead: mock(async () => {}),
    ...overrides,
  }
}

describe("Phase 3 — WhatsApp Studio Conversations & Messages UseCases", () => {
  it("ListConversationsUseCase restricts operator to own/unowned conversations and gives full visibility to manager", async () => {
    const listConversations = mock(async () => ({ items: [], nextCursor: null }))
    const repo = makeRepositoryMock({ listConversations })
    const useCase = new ListConversationsUseCase(repo, makeFeatureAccessService(true))

    await useCase.listConversations({
      access: makeAccess({ profileId: "op-1", teamMember: { role: "operator", functions: ["SDR"] } }),
      search: "Maria",
    })
    expect(listConversations).toHaveBeenLastCalledWith(
      expect.objectContaining({
        teamId: "team-1",
        restrictToProfileId: "op-1",
        search: "Maria",
      }),
    )

    await useCase.listConversations({
      access: makeAccess({ profileId: "mgr-1", teamMember: { role: "manager", functions: [] } }),
    })
    expect(listConversations).toHaveBeenLastCalledWith(
      expect.objectContaining({
        teamId: "team-1",
        restrictToProfileId: null,
      }),
    )
  })

  it("ListConversationsUseCase blocks operator from marking another operator's conversation as read", async () => {
    const repo = makeRepositoryMock({
      findConversationById: mock(async () =>
        makeConversation({ sdrProfileId: "other-op", closerProfileId: null }),
      ),
    })
    const useCase = new ListConversationsUseCase(repo, makeFeatureAccessService(true))

    const result = await useCase.markAsRead({
      access: makeAccess({ profileId: "op-1" }),
      conversationId: "conv-1",
    })

    expect(result.status).toBe(403)
    expect(result.output.isValid).toBe(false)
  })

  it("StartOrGetConversationUseCase creates conversation from lead, fetches avatar and sends initialMessage", async () => {
    const createdConv = makeConversation({
      id: "conv-new",
      leadId: "lead-1",
      sdrProfileId: "sdr-1",
      closerProfileId: "closer-1",
      contactAvatarUrl: "https://cdn.example.com/avatar.jpg",
    })
    const createConversation = mock(async () => createdConv)
    const insertMessageIdempotent = mock(async () => ({ created: true, id: "msg-init" }))
    const repo = makeRepositoryMock({
      createConversation,
      findConversationById: mock(async () => createdConv),
      insertMessageIdempotent,
    })
    const provider = makeProviderMock()
    const useCase = new StartOrGetConversationUseCase(repo, provider, makeFeatureAccessService(true))

    const result = await useCase.execute({
      access: makeAccess({ isMaster: true, teamMember: { role: "manager", functions: [] } }),
      leadId: "lead-1",
      initialMessage: "Olá Maria!",
    })

    expect(result.status).toBe(200)
    expect(result.output.isValid).toBe(true)
    expect(createConversation).toHaveBeenCalledWith(
      expect.objectContaining({
        leadId: "lead-1",
        sdrProfileId: "sdr-1",
        closerProfileId: "closer-1",
        contactPhone: "5511988887777",
        contactAvatarUrl: "https://cdn.example.com/avatar.jpg",
      }),
    )
    expect(provider.sendText).toHaveBeenCalledWith({
      sessionId: "team-team-1",
      to: "5511988887777",
      text: "Olá Maria!",
    })
    expect(insertMessageIdempotent).toHaveBeenCalledTimes(1)
  })

  it("SendMessageUseCase rejects when WhatsApp connection is disconnected", async () => {
    const repo = makeRepositoryMock({
      findConnectionByTeamId: mock(async () => makeConnection({ status: "disconnected" })),
    })
    const provider = makeProviderMock()
    const useCase = new SendMessageUseCase(repo, provider, makeFeatureAccessService(true))

    const result = await useCase.sendMessage({
      access: makeAccess({ isMaster: true, teamMember: { role: "manager", functions: [] } }),
      conversationId: "conv-1",
      type: "text",
      content: "Oi",
    })

    expect(result.status).toBe(409)
    expect(provider.sendText).not.toHaveBeenCalled()
  })

  it("SendMessageUseCase rejects the internal storage: media reference from clients", async () => {
    const provider = makeProviderMock()
    const useCase = new SendMessageUseCase(makeRepositoryMock(), provider, makeFeatureAccessService(true))

    const result = await useCase.sendMessage({
      access: makeAccess({ isMaster: true, teamMember: { role: "manager", functions: [] } }),
      conversationId: "conv-1",
      type: "image",
      mediaUrl: "storage:team-2/conv-9/segredo.jpg",
    })

    expect(result.status).toBe(400)
    expect(provider.sendImage).not.toHaveBeenCalled()
  })

  it("SendMessageUseCase.listMessages resolves media only within the team and conversation scope", async () => {
    const resolveMedia = mock(
      async (stored: string | null, _scope: { teamId: string; conversationId: string }) => stored,
    )
    const repo = makeRepositoryMock({
      listMessages: mock(async () => ({
        items: [
          {
            id: "m1",
            conversationId: "conv-1",
            externalMessageId: "ABC",
            direction: "inbound",
            type: "image",
            content: null,
            mediaUrl: "storage:team-1/conv-1/x.jpg",
            mediaMimeType: null,
            mediaFileName: null,
            status: "delivered",
            sentByProfileId: null,
            timestamp: new Date("2026-12-10T10:00:00Z"),
          },
        ],
        nextCursor: null,
      })) as never,
    })
    const useCase = new SendMessageUseCase(repo, makeProviderMock(), makeFeatureAccessService(true), resolveMedia)

    const result = await useCase.listMessages({
      access: makeAccess({ isMaster: true, teamMember: { role: "manager", functions: [] } }),
      conversationId: "conv-1",
    })

    expect(result.status).toBe(200)
    expect(resolveMedia).toHaveBeenCalledTimes(1)
    expect(resolveMedia.mock.calls[0]?.[0]).toBe("storage:team-1/conv-1/x.jpg")
    expect(resolveMedia.mock.calls[0]?.[1]).toEqual({ teamId: "team-1", conversationId: "conv-1" })
  })

  it("SendMessageUseCase dispatches image media message and updates preview", async () => {
    const updateConversationAfterOutboundMessage = mock(async () => {})
    const repo = makeRepositoryMock({ updateConversationAfterOutboundMessage })
    const provider = makeProviderMock()
    const useCase = new SendMessageUseCase(repo, provider, makeFeatureAccessService(true))

    const result = await useCase.sendMessage({
      access: makeAccess({ isMaster: true, teamMember: { role: "manager", functions: [] } }),
      conversationId: "conv-1",
      type: "image",
      mediaUrl: "https://cdn.example.com/foto.png",
      content: "Proposta",
    })

    expect(result.status).toBe(201)
    expect(provider.sendImage).toHaveBeenCalledWith({
      sessionId: "team-team-1",
      to: "5511988887777",
      image: "https://cdn.example.com/foto.png",
      caption: "Proposta",
    })
    expect(updateConversationAfterOutboundMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "conv-1",
        lastMessagePreview: "Proposta",
      }),
    )
  })

  it("SendMessageUseCase.uploadMedia uploads file, infers media type and returns signedUrl", async () => {
    const repo = makeRepositoryMock()
    const provider = makeProviderMock()
    const uploadFile = mock(async () => ({
      success: true,
      fileId: "team-1/conv-1/123-abc.png",
    }))
    const createSignedUrl = mock(async () => ({
      success: true,
      signedUrl: "https://storage.example.com/signed/123-abc.png",
    }))
    const useCase = new SendMessageUseCase(
      repo,
      provider,
      makeFeatureAccessService(true),
      async (url) => url ?? null,
      { uploadFile, createSignedUrl },
    )

    const file = new File(["binary"], "proposta.png", { type: "image/png" })
    const result = await useCase.uploadMedia({
      access: makeAccess({ isMaster: true, teamMember: { role: "manager", functions: [] } }),
      conversationId: "conv-1",
      file,
    })

    expect(result.status).toBe(201)
    expect(result.output.isValid).toBe(true)
    expect(result.output.result).toEqual({
      mediaUrl: "https://storage.example.com/signed/123-abc.png",
      type: "image",
      fileName: "proposta.png",
      mimeType: "image/png",
      size: 6,
    })
    expect(uploadFile).toHaveBeenCalledTimes(1)
    expect(createSignedUrl).toHaveBeenCalledTimes(1)
  })

  it("blocks voice recording upload when the backoffice flag is off", async () => {
    const uploadFile = mock(async () => ({ success: true, fileId: "unused" }))
    const repo = makeRepositoryMock({
      getBackofficeDapiConfig: mock(async () => ({
        apiKey: null,
        baseUrl: "https://api.d-api.cloud",
        webhookSecret: null,
        webhookSecretPrevious: null,
        audioRecordingEnabled: false,
        audioRecordingTeamIds: [],
        audioTranscriptionEnabled: false,
        audioTranscriptionTeamIds: [],
        audioTranscriptionUserIds: [],
        whisperBaseUrl: null,
        whisperApiKey: null,
        whisperModel: null,
        whisperTimeoutMs: null,
        updatedAt: null,
      })),
    })
    const useCase = new SendMessageUseCase(
      repo,
      makeProviderMock(),
      makeFeatureAccessService(true),
      async (url) => url ?? null,
      { uploadFile },
    )

    const result = await useCase.uploadMedia({
      access: makeAccess(),
      conversationId: "conv-1",
      file: new File(["audio"], "voice.ogg", { type: "audio/ogg" }),
      origin: "voice_recording",
    })

    expect(result.status).toBe(403)
    expect(result.output.errorMessages).toContain("Gravação de áudio desativada")
    expect(uploadFile).not.toHaveBeenCalled()
  })

  it("allows voice recording upload for a team grant", async () => {
    const uploadFile = mock(async () => ({ success: true, fileId: "team-1/conv-1/audio.ogg" }))
    const repo = makeRepositoryMock({
      getBackofficeDapiConfig: mock(async () => ({
        apiKey: null,
        baseUrl: "https://api.d-api.cloud",
        webhookSecret: null,
        webhookSecretPrevious: null,
        audioRecordingEnabled: false,
        audioRecordingTeamIds: ["team-1"],
        audioTranscriptionEnabled: false,
        audioTranscriptionTeamIds: [],
        audioTranscriptionUserIds: [],
        whisperBaseUrl: null,
        whisperApiKey: null,
        whisperModel: null,
        whisperTimeoutMs: null,
        updatedAt: null,
      })),
    })
    const useCase = new SendMessageUseCase(
      repo,
      makeProviderMock(),
      makeFeatureAccessService(true),
      async (url) => url ?? null,
      {
        uploadFile,
        createSignedUrl: async () => ({ success: true, signedUrl: "https://storage.test/audio.ogg" }),
      },
    )

    const result = await useCase.uploadMedia({
      access: makeAccess(),
      conversationId: "conv-1",
      file: new File(["audio"], "voice.ogg", { type: "audio/ogg" }),
      origin: "voice_recording",
    })

    expect(result.status).toBe(201)
    expect(result.output.isValid).toBe(true)
    expect(uploadFile).toHaveBeenCalledTimes(1)
  })

  it("LinkConversationLeadUseCase links lead, inherits SDR/Closer when unowned, and refreshes avatar", async () => {
    const updateConversationLeadLink = mock(async () =>
      makeConversation({
        leadId: "lead-1",
        sdrProfileId: "sdr-1",
        closerProfileId: "closer-1",
        contactAvatarUrl: "https://cdn.example.com/avatar.jpg",
      }),
    )
    const repo = makeRepositoryMock({ updateConversationLeadLink })
    const provider = makeProviderMock()
    const useCase = new LinkConversationLeadUseCase(repo, provider, makeFeatureAccessService(true))

    const result = await useCase.execute({
      access: makeAccess({ isMaster: true, teamMember: { role: "manager", functions: [] } }),
      conversationId: "conv-1",
      leadId: "lead-1",
    })

    expect(result.status).toBe(200)
    expect(updateConversationLeadLink).toHaveBeenCalledWith({
      conversationId: "conv-1",
      teamId: "team-1",
      leadId: "lead-1",
      sdrProfileId: "sdr-1",
      closerProfileId: "closer-1",
      contactAvatarUrl: "https://cdn.example.com/avatar.jpg",
    })
  })

  it("AssignConversationUseCase lets operator self-assign unowned conversation and blocks reassigning owned ones", async () => {
    const updateConversationAssignment = mock(async () =>
      makeConversation({ closerProfileId: "op-closer" }),
    )
    const repo = makeRepositoryMock({ updateConversationAssignment })
    const useCase = new AssignConversationUseCase(repo, makeFeatureAccessService(true))

    const selfAssign = await useCase.execute({
      access: makeAccess({
        profileId: "op-closer",
        teamMember: { role: "operator", functions: ["CLOSER"] },
      }),
      conversationId: "conv-1",
    })

    expect(selfAssign.status).toBe(200)
    expect(updateConversationAssignment).toHaveBeenCalledWith({
      conversationId: "conv-1",
      sdrProfileId: undefined,
      closerProfileId: "op-closer",
    })

    const ownedRepo = makeRepositoryMock({
      findConversationById: mock(async () => makeConversation({ sdrProfileId: "other-op" })),
    })
    const ownedUseCase = new AssignConversationUseCase(ownedRepo, makeFeatureAccessService(true))
    const denied = await ownedUseCase.execute({
      access: makeAccess({ profileId: "op-closer" }),
      conversationId: "conv-1",
      closerProfileId: "op-closer",
    })

    expect(denied.status).toBe(403)
  })

  it("AssignConversationUseCase aceita qualquer papel do time, desde que tenha a função SDR/CLOSER do campo escolhido", async () => {
    const updateConversationAssignment = mock(async () =>
      makeConversation({ sdrProfileId: "manager-sdr", closerProfileId: "op-closer" }),
    )
    const findTeamMemberFunctions = mock(async (_teamId: string, profileId: string) =>
      profileId === "manager-sdr" ? ["SDR", "CLOSER"] : ["CLOSER"],
    )
    const repo = makeRepositoryMock({ updateConversationAssignment, findTeamMemberFunctions })
    const useCase = new AssignConversationUseCase(repo, makeFeatureAccessService(true))
    const access = makeAccess({ isMaster: true, teamMember: { role: "manager", functions: [] } })

    const ok = await useCase.execute({
      access,
      conversationId: "conv-1",
      sdrProfileId: "manager-sdr",
      closerProfileId: "op-closer",
    })
    expect(ok.status).toBe(200)

    const closerWithoutFunction = await useCase.execute({
      access,
      conversationId: "conv-1",
      sdrProfileId: "op-closer",
    })
    expect(closerWithoutFunction.status).toBe(400)
    expect(closerWithoutFunction.output.errorMessages[0]).toContain("função SDR")
  })

  it("AssignConversationUseCase recusa responsável que não pertence ao time", async () => {
    const repo = makeRepositoryMock({ findTeamMemberFunctions: mock(async () => null) })
    const useCase = new AssignConversationUseCase(repo, makeFeatureAccessService(true))

    const result = await useCase.execute({
      access: makeAccess({ isMaster: true, teamMember: { role: "manager", functions: [] } }),
      conversationId: "conv-1",
      closerProfileId: "stranger",
    })

    expect(result.status).toBe(400)
  })
})
