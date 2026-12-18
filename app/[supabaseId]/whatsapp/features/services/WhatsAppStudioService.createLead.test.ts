import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { WhatsAppStudioService } from "./WhatsAppStudioService"

type FetchCall = { url: string; init?: RequestInit }

const originalFetch = globalThis.fetch
let calls: FetchCall[] = []

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

function mockFetch(responses: Response[]) {
  calls = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    const next = responses.shift()
    if (!next) throw new Error("fetch inesperado")
    return next
  }) as typeof fetch
}

const conversationResponse = {
  id: "conv-1",
  leadId: "lead-1",
  contactPhone: "5511999998888",
}

describe("WhatsAppStudioService.createLeadAndLink", () => {
  beforeEach(() => {
    calls = []
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it("cria o lead e o atrela à conversa", async () => {
    mockFetch([
      jsonResponse(201, { isValid: true, errorMessages: [], result: { id: "lead-1", name: "Ana" } }),
      jsonResponse(200, { isValid: true, errorMessages: [], result: conversationResponse }),
    ])

    const service = new WhatsAppStudioService()
    const conversation = await service.createLeadAndLink("user-1", "team-1", "conv-1", {
      name: "  Ana  ",
      phone: "5511999998888",
    })

    expect(conversation).toEqual(conversationResponse as never)
    expect(calls).toHaveLength(2)

    const [createCall, linkCall] = calls
    expect(createCall.url).toBe("/api/q/leads")
    expect(createCall.init?.method).toBe("POST")
    expect(createCall.init?.headers).toEqual({
      "Content-Type": "application/json",
      "x-supabase-user-id": "user-1",
      "x-team-id": "team-1",
    })
    expect(JSON.parse(String(createCall.init?.body))).toEqual({
      name: "Ana",
      phone: "5511999998888",
    })

    expect(linkCall.url).toBe("/api/q/teams/team-1/whatsapp-studio/conversations/conv-1/link-lead")
    expect(linkCall.init?.method).toBe("PATCH")
    expect(JSON.parse(String(linkCall.init?.body))).toEqual({ leadId: "lead-1", action: "link" })
  })

  it("omite o telefone vazio ao criar o lead", async () => {
    mockFetch([
      jsonResponse(201, { isValid: true, errorMessages: [], result: { id: "lead-2" } }),
      jsonResponse(200, { isValid: true, errorMessages: [], result: conversationResponse }),
    ])

    await new WhatsAppStudioService().createLeadAndLink("user-1", "team-1", "conv-1", {
      name: "Ana",
      phone: "  ",
    })

    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ name: "Ana" })
  })

  it("informa que o lead foi criado mas não atrelado quando o vínculo falha", async () => {
    mockFetch([
      jsonResponse(201, { isValid: true, errorMessages: [], result: { id: "lead-1" } }),
      jsonResponse(500, { isValid: false, errorMessages: ["conversa indisponível"], result: null }),
    ])

    const promise = new WhatsAppStudioService().createLeadAndLink("user-1", "team-1", "conv-1", {
      name: "Ana",
    })

    await expect(promise).rejects.toThrow(
      "Lead criado (id lead-1), mas não foi atrelado à conversa: conversa indisponível",
    )
    expect(calls).toHaveLength(2)
  })

  it("não tenta atrelar quando a criação do lead falha", async () => {
    mockFetch([
      jsonResponse(400, { isValid: false, errorMessages: ["Telefone deve ter pelo menos 10 dígitos"], result: null }),
    ])

    const promise = new WhatsAppStudioService().createLeadAndLink("user-1", "team-1", "conv-1", {
      name: "Ana",
      phone: "123",
    })

    await expect(promise).rejects.toThrow("Telefone deve ter pelo menos 10 dígitos")
    expect(calls).toHaveLength(1)
  })
})
