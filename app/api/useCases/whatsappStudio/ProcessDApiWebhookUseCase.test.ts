import { describe, expect, it } from "bun:test"
import { ProcessDApiWebhookUseCase } from "./ProcessDApiWebhookUseCase"
import type { TeamWhatsAppConnectionRecord } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { WhatsAppStudioMediaArchivePayload } from "@/lib/queues/whatsapp-studio-media-archive"

function makeConnection(
  overrides: Partial<TeamWhatsAppConnectionRecord> = {},
): TeamWhatsAppConnectionRecord {
  return {
    id: "conn-1",
    teamId: "team-1",
    sessionId: "team-team-1",
    webhookToken: "valid-token",
    status: "connecting",
    isEnabled: true,
    phoneNumber: null,
    displayName: null,
    qrCode: null,
    qrCodeImage: null,
    connectedAt: null,
    disconnectedReason: null,
    createdByProfileId: "profile-1",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }
}

describe("ProcessDApiWebhookUseCase", () => {
  it("rejects unknown webhookToken or mismatched sessionId", async () => {
    const useCase = new ProcessDApiWebhookUseCase(
      {
        findConnectionByWebhookToken: async (tok) =>
          tok === "valid-token" ? makeConnection() : null,
        updateConnectionBySessionId: async () => null,
        claimDisconnectFromConnected: async () => false,
        findUniqueLeadMatchByPhone: async () => null,
        upsertConversationFromWebhook: async () => ({ id: "conv-1", contactAvatarUrl: null }),
        insertMessageIdempotent: async () => ({ created: true, id: "msg-1" }),
        updateMessageContentByExternalId: async () => undefined,
        markMessageDeletedByExternalId: async () => undefined,
        updateMessageStatusByExternalId: async () => undefined,
        updateConversationAvatar: async () => undefined,
      },
      { getContactAvatar: async () => null },
    )

    const missing = await useCase.execute("wrong-token", {
      event: "connection.status",
      sessionId: "team-team-1",
    })
    expect(missing.isValid).toBe(false)

    const mismatched = await useCase.execute("valid-token", {
      event: "connection.status",
      sessionId: "other-session",
    })
    expect(mismatched.isValid).toBe(false)
  })

  it("updates connection to connected and clears QR on connection.status", async () => {
    let updatedData: Record<string, unknown> = {}
    const useCase = new ProcessDApiWebhookUseCase(
      {
        findConnectionByWebhookToken: async () => makeConnection(),
        updateConnectionBySessionId: async (_sid, data) => {
          updatedData = data as Record<string, unknown>
          return makeConnection({ status: "connected" })
        },
        claimDisconnectFromConnected: async () => false,
        findUniqueLeadMatchByPhone: async () => null,
        upsertConversationFromWebhook: async () => ({ id: "conv-1", contactAvatarUrl: null }),
        insertMessageIdempotent: async () => ({ created: true, id: "msg-1" }),
        updateMessageContentByExternalId: async () => undefined,
        markMessageDeletedByExternalId: async () => undefined,
        updateMessageStatusByExternalId: async () => undefined,
        updateConversationAvatar: async () => undefined,
      },
      { getContactAvatar: async () => null },
    )

    const output = await useCase.execute("valid-token", {
      event: "connection.status",
      sessionId: "team-team-1",
      data: {
        status: "connected",
        phone: "5511999998888",
        name: "Corretora Alfa",
      },
    })

    expect(output.isValid).toBe(true)
    expect(updatedData.status).toBe("connected")
    expect(updatedData.qrCode).toBeNull()
    expect(updatedData.qrCodeImage).toBeNull()
    expect(updatedData.phoneNumber).toBe("5511999998888")
  })

  it("persists inbound messages, links unique lead, fetches avatar and updates read status", async () => {
    let upsertedLeadId = null as string | null
    let insertedDirection = ""
    let savedAvatar = ""
    let updatedStatus = ""

    const useCase = new ProcessDApiWebhookUseCase(
      {
        findConnectionByWebhookToken: async () => makeConnection({ status: "connected" }),
        updateConnectionBySessionId: async () => null,
        claimDisconnectFromConnected: async () => false,
        findUniqueLeadMatchByPhone: async () => ({
          id: "lead-1",
          assignedTo: "sdr-1",
          closerId: "closer-1",
        }),
        upsertConversationFromWebhook: async (input) => {
          upsertedLeadId = input.leadId
          return { id: "conv-1", contactAvatarUrl: null }
        },
        insertMessageIdempotent: async (input) => {
          insertedDirection = input.direction
          return { created: true, id: "msg-1" }
        },
        updateMessageContentByExternalId: async () => undefined,
        markMessageDeletedByExternalId: async () => undefined,
        updateMessageStatusByExternalId: async (_tid, _eid, status) => {
          updatedStatus = status
        },
        updateConversationAvatar: async (_cid, url) => {
          savedAvatar = url
        },
      },
      {
        getContactAvatar: async () => "https://cdn.whatsapp.net/avatar.jpg",
      },
    )

    const msgRes = await useCase.execute("valid-token", {
      event: "messages.received",
      sessionId: "team-team-1",
      data: {
        id: "ext-msg-1",
        type: "text",
        message: "Olá, quero cotar um plano",
        fromMe: false,
        is_group: false,
        from: { jid: "5511988887777@s.whatsapp.net", name: "Maria" },
        to: { jid: "5511999998888@s.whatsapp.net", name: "Alfa" },
        timestamp: 1769295092000,
      },
    })

    expect(msgRes.isValid).toBe(true)
    expect(upsertedLeadId).toBe("lead-1")
    expect(insertedDirection).toBe("inbound")
    expect(savedAvatar).toBe("https://cdn.whatsapp.net/avatar.jpg")

    const readRes = await useCase.execute("valid-token", {
      event: "message.read",
      sessionId: "team-team-1",
      // Formato real da D-API (/whatsapp/webhooks/status-de-mensagens).
      data: { message_id: "ext-msg-1", remote_jid: "5511999999999@s.whatsapp.net" },
    })
    expect(readRes.isValid).toBe(true)
    expect(updatedStatus).toBe("read")
  })

  function makeMediaUseCase(overrides: {
    created: boolean
    enqueue?: (payload: WhatsAppStudioMediaArchivePayload) => Promise<unknown>
    onInsert?: (input: { externalMessageId: string | null; mediaUrl: string | null }) => void
    onStatus?: (externalMessageId: string) => void
  }) {
    return new ProcessDApiWebhookUseCase(
      {
        findConnectionByWebhookToken: async () => makeConnection({ status: "connected" }),
        updateConnectionBySessionId: async () => null,
        claimDisconnectFromConnected: async () => false,
        findUniqueLeadMatchByPhone: async () => null,
        upsertConversationFromWebhook: async () => ({ id: "conv-1", contactAvatarUrl: "x" }),
        insertMessageIdempotent: async (input) => {
          overrides.onInsert?.({ externalMessageId: input.externalMessageId, mediaUrl: input.mediaUrl })
          return { created: overrides.created, id: "msg-1" }
        },
        updateMessageContentByExternalId: async () => undefined,
        markMessageDeletedByExternalId: async () => undefined,
        updateMessageStatusByExternalId: async (_t, externalId) => {
          overrides.onStatus?.(externalId)
        },
        updateConversationAvatar: async () => undefined,
      },
      { getContactAvatar: async () => null },
      overrides.enqueue ?? (async () => ({ messageId: "q-1" })),
    )
  }

  const imagePayload = {
    event: "messages.received",
    sessionId: "team-team-1",
    data: {
      id: "ac9831dda691236ba3ce4909a187b703",
      type: "image",
      message: "",
      fromMe: false,
      is_group: false,
      media_url: "https://media.d-api.cloud/v1/abc.jpg",
      media_data: { mimetype: "image/jpeg", filename: "foto.jpg" },
      from: { jid: "5511988887777@s.whatsapp.net", name: "Maria" },
      to: { jid: "5511999998888@s.whatsapp.net", name: "Alfa" },
      timestamp: 1769295092000,
    },
  }

  it("enfileira o arquivamento da mídia recebida e normaliza o id", async () => {
    let insertedId = null as string | null
    const enqueued: WhatsAppStudioMediaArchivePayload[] = []
    const useCase = makeMediaUseCase({
      created: true,
      enqueue: async (payload) => {
        enqueued.push(payload)
      },
      onInsert: (input) => {
        insertedId = input.externalMessageId
      },
    })

    const res = await useCase.execute("valid-token", imagePayload)

    expect(res.isValid).toBe(true)
    expect(insertedId).toBe("AC9831DDA691236BA3CE4909A187B703")
    expect(enqueued).toEqual([
      {
        teamId: "team-1",
        conversationId: "conv-1",
        messageId: "msg-1",
        sourceUrl: "https://media.d-api.cloud/v1/abc.jpg",
        mimeType: "image/jpeg",
        fileName: "foto.jpg",
      },
    ])
  })

  it("não enfileira mensagem duplicada e segue 200 se a fila falhar", async () => {
    let enqueued = 0
    const duplicate = makeMediaUseCase({
      created: false,
      enqueue: async () => {
        enqueued += 1
      },
    })
    const queueDown = makeMediaUseCase({
      created: true,
      enqueue: async () => {
        throw new Error("queue unavailable")
      },
    })

    expect((await duplicate.execute("valid-token", imagePayload)).isValid).toBe(true)
    expect(enqueued).toBe(0)
    expect((await queueDown.execute("valid-token", imagePayload)).isValid).toBe(true)
  })

  it("descarta media_url com prefixo interno storage: vindo no payload", async () => {
    let storedMediaUrl: string | null = "unset"
    let enqueued = 0
    const useCase = makeMediaUseCase({
      created: true,
      enqueue: async () => {
        enqueued += 1
      },
      onInsert: (input) => {
        storedMediaUrl = input.mediaUrl
      },
    })

    await useCase.execute("valid-token", {
      ...imagePayload,
      data: { ...imagePayload.data, media_url: "storage:team-2/conv-9/segredo.jpg" },
    })

    expect(storedMediaUrl as string | null).toBeNull()
    expect(enqueued).toBe(0)
  })

  it("normaliza o id de message.delivered para casar com o id guardado", async () => {
    let statusId = ""
    const useCase = makeMediaUseCase({
      created: true,
      onStatus: (id) => {
        statusId = id
      },
    })

    await useCase.execute("valid-token", {
      event: "message.delivered",
      sessionId: "team-team-1",
      data: { message_id: "ac9831dda691236ba3ce4909a187b703" },
    })

    expect(statusId).toBe("AC9831DDA691236BA3CE4909A187B703")
  })

  it("notifica o master por e-mail quando uma conexão ativa é desconectada", async () => {
    const notifications: Array<{ teamId: string; connectionId: string; reason: string | null }> = []
    const useCase = new ProcessDApiWebhookUseCase(
      {
        findConnectionByWebhookToken: async () => makeConnection({ status: "connected" }),
        updateConnectionBySessionId: async () => makeConnection({ status: "logged_out" }),
        claimDisconnectFromConnected: async () => true,
        findUniqueLeadMatchByPhone: async () => null,
        upsertConversationFromWebhook: async () => ({ id: "conv-1", contactAvatarUrl: null }),
        insertMessageIdempotent: async () => ({ created: true, id: "msg-1" }),
        updateMessageContentByExternalId: async () => undefined,
        markMessageDeletedByExternalId: async () => undefined,
        updateMessageStatusByExternalId: async () => undefined,
        updateConversationAvatar: async () => undefined,
      },
      { getContactAvatar: async () => null },
      async () => undefined,
      async () => undefined,
      async (input) => {
        notifications.push(input)
      },
    )

    const output = await useCase.execute("valid-token", {
      event: "connection.status",
      sessionId: "team-team-1",
      data: { status: "logged_out", reason: "401: logged out from another device" },
    })

    expect(output.isValid).toBe(true)
    expect(notifications).toEqual([
      {
        teamId: "team-1",
        connectionId: "conn-1",
        reason: "401: logged out from another device",
      },
    ])
  })

  it("não envia e-mail duplicado se a conexão já estava desconectada", async () => {
    let notified = 0
    const useCase = new ProcessDApiWebhookUseCase(
      {
        findConnectionByWebhookToken: async () => makeConnection({ status: "logged_out" }),
        updateConnectionBySessionId: async () => makeConnection({ status: "disconnected" }),
        claimDisconnectFromConnected: async () => false,
        findUniqueLeadMatchByPhone: async () => null,
        upsertConversationFromWebhook: async () => ({ id: "conv-1", contactAvatarUrl: null }),
        insertMessageIdempotent: async () => ({ created: true, id: "msg-1" }),
        updateMessageContentByExternalId: async () => undefined,
        markMessageDeletedByExternalId: async () => undefined,
        updateMessageStatusByExternalId: async () => undefined,
        updateConversationAvatar: async () => undefined,
      },
      { getContactAvatar: async () => null },
      async () => undefined,
      async () => undefined,
      async () => {
        notified += 1
      },
    )

    const output = await useCase.execute("valid-token", {
      event: "connection.status",
      sessionId: "team-team-1",
      data: { status: "disconnected" },
    })

    expect(output.isValid).toBe(true)
    expect(notified).toBe(0)
  })
})
