import { describe, expect, it } from "bun:test"
import { EditMessageUseCase } from "./EditMessageUseCase"
import { DeleteMessageUseCase } from "./DeleteMessageUseCase"
import { ProcessDApiWebhookUseCase } from "./ProcessDApiWebhookUseCase"

const SENT_AT = new Date("2026-12-15T12:00:00Z")

function makeMessage(overrides: Record<string, unknown> = {}) {
  return {
    id: "msg-1",
    conversationId: "conv-1",
    direction: "outbound" as const,
    type: "text" as const,
    sentByProfileId: "author",
    deletedAt: null,
    timestamp: SENT_AT,
    externalMessageId: "EXT-1",
    conversation: {
      contactPhone: "5511999999999",
      contactJid: null,
      connection: { sessionId: "team-1" },
    },
    ...overrides,
  }
}

function makeRepo(message: ReturnType<typeof makeMessage> | null) {
  const calls: string[] = []
  return {
    calls,
    repo: {
      findMessageForAction: async () => message,
      findConversationById: async () => ({ id: "conv-1", sdrProfileId: null, closerProfileId: null }),
      findConnectionByTeamId: async () => ({ sessionId: "team-1", isEnabled: true, status: "connected" }),
      updateMessageContent: async () => calls.push("updateMessageContent"),
      markMessageDeleted: async () => calls.push("markMessageDeleted"),
    } as never,
  }
}

const access = (role: string, profileId = "author") =>
  ({
    teamId: "team-1",
    profileId,
    isMaster: false,
    teamMember: { role, functions: [] },
  }) as never

const noopBroadcast = async () => undefined
const addonOn = { hasTeamFeatureAccess: async () => true } as never
const addonOff = { hasTeamFeatureAccess: async () => false } as never

describe("EditMessageUseCase", () => {
  it("bloqueia quem não é o autor com 403", async () => {
    const { repo } = makeRepo(makeMessage())
    const useCase = new EditMessageUseCase(repo, { editMessage: async () => undefined }, noopBroadcast, addonOn)
    const result = await useCase.execute({
      access: access("manager", "other"),
      messageId: "msg-1",
      text: "novo",
      now: SENT_AT,
    })
    expect(result.status).toBe(403)
  })

  it("bloqueia edição depois de 15 min com 409 e não chama o provider", async () => {
    const { repo } = makeRepo(makeMessage())
    let called = false
    const useCase = new EditMessageUseCase(
      repo,
      {
        editMessage: async () => {
          called = true
        },
      },
      noopBroadcast,
      addonOn,
    )
    const result = await useCase.execute({
      access: access("operator"),
      messageId: "msg-1",
      text: "novo",
      now: new Date(SENT_AT.getTime() + 16 * 60 * 1000),
    })
    expect(result.status).toBe(409)
    expect(called).toBe(false)
  })

  it("edita dentro da janela: chama provider e grava conteúdo", async () => {
    const { repo, calls } = makeRepo(makeMessage())
    const sent: Array<{ text: string; externalMessageId: string }> = []
    const useCase = new EditMessageUseCase(
      repo,
      {
        editMessage: async (input) => {
          sent.push({ text: input.text, externalMessageId: input.externalMessageId })
        },
      },
      noopBroadcast,
      addonOn,
    )
    const result = await useCase.execute({
      access: access("operator"),
      messageId: "msg-1",
      text: "  corrigido  ",
      now: new Date(SENT_AT.getTime() + 60 * 1000),
    })
    expect(result.status).toBe(200)
    expect(sent).toEqual([{ text: "corrigido", externalMessageId: "EXT-1" }])
    expect(calls).toEqual(["updateMessageContent"])
  })
})

describe("DeleteMessageUseCase", () => {
  it("sem add-on, nega antes de tocar no provider", async () => {
    const { repo } = makeRepo(makeMessage())
    let called = false
    const useCase = new DeleteMessageUseCase(
      repo,
      {
        deleteMessage: async () => {
          called = true
        },
      },
      noopBroadcast,
      addonOff,
    )
    const result = await useCase.execute({ access: access("operator"), messageId: "msg-1" })
    expect(result.status).toBe(403)
    expect(called).toBe(false)
  })

  it("nega operador que não é o autor com 403", async () => {
    const { repo } = makeRepo(makeMessage())
    const useCase = new DeleteMessageUseCase(repo, { deleteMessage: async () => undefined }, noopBroadcast, addonOn)
    const result = await useCase.execute({ access: access("operator", "other"), messageId: "msg-1" })
    expect(result.status).toBe(403)
  })

  it("autor apaga para todos e grava a exclusão", async () => {
    const { repo, calls } = makeRepo(makeMessage())
    const forEveryone: boolean[] = []
    const useCase = new DeleteMessageUseCase(
      repo,
      {
        deleteMessage: async (input) => {
          forEveryone.push(input.forEveryone)
        },
      },
      noopBroadcast,
      addonOn,
    )
    const result = await useCase.execute({ access: access("operator"), messageId: "msg-1" })
    expect(result.status).toBe(200)
    expect(forEveryone).toEqual([true])
    expect(calls).toEqual(["markMessageDeleted"])
  })
})

describe("ProcessDApiWebhookUseCase: edição e exclusão", () => {
  function makeWebhookUseCase(log: string[]) {
    return new ProcessDApiWebhookUseCase(
      {
        findConnectionByWebhookToken: async () => ({
          id: "conn-1",
          teamId: "team-1",
          sessionId: "team-team-1",
          status: "connected",
        }),
        updateConnectionBySessionId: async () => null,
        findUniqueLeadMatchByPhone: async () => null,
        upsertConversationFromWebhook: async () => ({ id: "conv-1", contactAvatarUrl: "x" }),
        insertMessageIdempotent: async (input: { quotedExternalMessageId?: string | null }) => {
          log.push(`insert:quoted=${input.quotedExternalMessageId ?? "none"}`)
          return { created: true, id: "new" }
        },
        updateMessageStatusByExternalId: async () => undefined,
        updateMessageContentByExternalId: async (_team: string, externalId: string, content: string, _at: Date, scope: { direction: string; contactPhone: string }) => {
          log.push(`edit:${externalId}:${content}:${scope.direction}:${scope.contactPhone}`)
        },
        markMessageDeletedByExternalId: async (_team: string, externalId: string, _at: Date, scope: { direction: string; contactPhone: string }) => {
          log.push(`delete:${externalId}:${scope.direction}:${scope.contactPhone}`)
        },
        updateConversationAvatar: async () => undefined,
      } as never,
      { getContactAvatar: async () => null } as never,
      async () => undefined,
      async () => undefined,
    )
  }

  it("edited_message atualiza a original e não insere mensagem nova", async () => {
    const log: string[] = []
    const result = await makeWebhookUseCase(log).execute("valid-token", {
      event: "messages.received",
      sessionId: "team-team-1",
      data: {
        id: "EVT-1",
        type: "edited_message",
        message: "Reunião às 15h (corrigido)",
        timestamp: 1769297051000,
        fromMe: false,
        from: { jid: "5511999999999@s.whatsapp.net" },
        data: { original_message_id: "ORIG-9" },
      },
    })
    expect(result.isValid).toBe(true)
    expect(log).toEqual(["edit:ORIG-9:Reunião às 15h (corrigido):inbound:5511999999999"])
  })

  it("resposta recebida repassa o id citado de context_info", async () => {
    const log: string[] = []
    await makeWebhookUseCase(log).execute("valid-token", {
      event: "messages.received",
      sessionId: "team-team-1",
      data: {
        id: "MSG-2",
        type: "text",
        message: "Sim, confirmo!",
        timestamp: 1769297088000,
        fromMe: false,
        from: { jid: "5511999999999@s.whatsapp.net" },
        context_info: { stanza_id: "ORIG-1", quoted_message_id: "ORIG-1" },
      },
    })
    expect(log).toContain("insert:quoted=ORIG-1")
  })

  it("message.deleted marca a mensagem como apagada", async () => {
    const log: string[] = []
    const result = await makeWebhookUseCase(log).execute("valid-token", {
      event: "message.deleted",
      sessionId: "team-team-1",
      data: { message_id: "ORIG-9", chat_jid: "5511999999999@s.whatsapp.net", is_from_me: true },
    })
    expect(result.isValid).toBe(true)
    expect(log).toEqual(["delete:ORIG-9:outbound:5511999999999"])
  })
})
