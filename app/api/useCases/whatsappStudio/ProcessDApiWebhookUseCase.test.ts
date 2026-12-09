import { describe, expect, it } from "bun:test"
import { ProcessDApiWebhookUseCase } from "./ProcessDApiWebhookUseCase"
import type { TeamWhatsAppConnectionRecord } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"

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
        findUniqueLeadMatchByPhone: async () => null,
        upsertConversationFromWebhook: async () => ({ id: "conv-1", contactAvatarUrl: null }),
        insertMessageIdempotent: async () => ({ created: true, id: "msg-1" }),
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
        findUniqueLeadMatchByPhone: async () => null,
        upsertConversationFromWebhook: async () => ({ id: "conv-1", contactAvatarUrl: null }),
        insertMessageIdempotent: async () => ({ created: true, id: "msg-1" }),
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
        updateMessageStatusByExternalId: async (_tid, _eid, status) => {
          updatedStatus = status
        },
        updateConversationAvatar: async (_cid, url) => {
          savedAvatar = url
        },
      },
      { getContactAvatar: async () => "https://cdn.whatsapp.net/avatar.jpg" },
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
      data: { id: "ext-msg-1" },
    })
    expect(readRes.isValid).toBe(true)
    expect(updatedStatus).toBe("read")
  })
})
