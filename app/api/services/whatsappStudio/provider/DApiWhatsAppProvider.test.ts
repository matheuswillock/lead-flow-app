import { describe, expect, it } from "bun:test"
import { DApiProviderError, DApiWhatsAppProvider } from "./DApiWhatsAppProvider"

describe("DApiWhatsAppProvider", () => {
  it("sends Authorization header without Bearer and configures ignoreGroups/ignoreStatus on createSession", async () => {
    let capturedUrl = ""
    let capturedHeaders: Record<string, string> = {}
    let capturedBody: Record<string, unknown> = {}

    const provider = new DApiWhatsAppProvider({
      apiKey: "dapi_secret_123",
      baseUrl: "https://api.d-api.cloud",
      fetchFn: (async (url, init) => {
        capturedUrl = String(url)
        capturedHeaders = (init?.headers ?? {}) as Record<string, string>
        capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
        return new Response(JSON.stringify({ success: true }), { status: 200 })
      }) as (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
    })

    await provider.createSession({
      sessionId: "team-1",
      webhookUrl: "https://app.test/api/webhooks/whatsapp/dapi/tok123",
    })

    expect(capturedUrl).toBe("https://api.d-api.cloud/api/v1/sessions")
    expect(capturedHeaders.Authorization).toBe("dapi_secret_123")
    expect(capturedBody.connectionMode).toBe("qr")
    expect(capturedBody.ignoreGroups).toBe(true)
    expect(capturedBody.ignoreStatus).toBe(true)
    expect(capturedBody.historySync).toBe(false)
    expect(capturedBody.receiveCalls).toBe(false)
  })

  it("ignores 409 conflict when session already exists on D-API", async () => {
    const provider = new DApiWhatsAppProvider({
      apiKey: "dapi_secret_123",
      fetchFn: (async () =>
        new Response(JSON.stringify({ error: "Session already exists" }), {
          status: 409,
        })) as (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
    })

    await expect(
      provider.createSession({
        sessionId: "team-1",
        webhookUrl: "https://app.test/api/webhooks/whatsapp/dapi/tok123",
      }),
    ).resolves.toBeUndefined()
  })

  it("reconnects the retained session through the documented connect endpoint", async () => {
    let requestedUrl = ""
    const provider = new DApiWhatsAppProvider({
      apiKey: "test-key",
      fetchFn: async (url) => {
        requestedUrl = String(url)
        return new Response(JSON.stringify({ success: true }))
      },
    })

    await provider.reconnectSession("team-1")
    expect(requestedUrl).toBe("https://api.d-api.cloud/api/v1/sessions/team-1/connect")
  })

  it("returns null gracefully when avatar is hidden or rate-limited", async () => {
    const provider = new DApiWhatsAppProvider({
      apiKey: "dapi_secret_123",
      fetchFn: (async () =>
        new Response(JSON.stringify({ error: "Hidden", code: "PROFILE_PICTURE_HIDDEN" }), {
          status: 404,
        })) as (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
    })

    const avatar = await provider.getContactAvatar({
      sessionId: "team-1",
      phone: "+55 (11) 99999-8888",
    })
    expect(avatar).toBeNull()
  })

  it("reads the contact photo from the documented avatar field", async () => {
    const provider = new DApiWhatsAppProvider({
      apiKey: "dapi_secret_123",
      fetchFn: (async () =>
        new Response(
          JSON.stringify({
            jid: "5511999998888@s.whatsapp.net",
            avatar: "https://media.d-api.cloud/v1/Tq8Vn2Hc6WxB0kRm4ZsJ7e.jpg",
          }),
          { status: 200 },
        )) as (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
    })

    const avatar = await provider.getContactAvatar({ sessionId: "team-1", phone: "5511999998888" })
    expect(avatar).toBe("https://media.d-api.cloud/v1/Tq8Vn2Hc6WxB0kRm4ZsJ7e.jpg")
  })

  it("gets the documented contact profile with business data and force refresh", async () => {
    let requestedUrl = ""
    const provider = new DApiWhatsAppProvider({
      apiKey: "test-key",
      fetchFn: async (url) => {
        requestedUrl = String(url)
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              phone: "5511999998888",
              contactName: "Saved name",
              pushName: "Public name",
              username: "public",
              isBusiness: true,
              isOfficial: false,
              isOnWhatsApp: true,
              status: "Atendimento comercial",
              avatar: "https://media.d-api.cloud/avatar.jpg",
              businessProfile: {
                email: "contato@example.com",
                address: "Rua segura, 1",
                description: "Atendimento comercial",
                websites: ["https://example.com"],
                categories: [{ name: "Serviços", internalId: "provider-only" }],
                taxId: "provider-only",
              },
            },
          }),
        )
      },
    })

    const profile = await provider.getContactProfile({
      sessionId: "team-1",
      phone: "+55 (11) 99999-8888",
      force: true,
    })

    expect(requestedUrl).toBe(
      "https://api.d-api.cloud/api/v1/contacts/5511999998888?sessionId=team-1&force=true",
    )
    expect(profile).toMatchObject({
      contactName: "Saved name",
      pushName: "Public name",
      isOnWhatsApp: true,
      businessProfile: { email: "contato@example.com" },
    })
    expect(profile.businessProfile).toEqual({
      email: "contato@example.com",
      address: "Rua segura, 1",
      description: "Atendimento comercial",
      websites: ["https://example.com"],
      categories: [{ name: "Serviços" }],
    })
  })

  it("reads the avatar nested under data when the response wraps it", async () => {
    const provider = new DApiWhatsAppProvider({
      apiKey: "dapi_secret_123",
      fetchFn: (async () =>
        new Response(
          JSON.stringify({ success: true, data: { avatar: "https://media.d-api.cloud/nested.jpg" } }),
          { status: 200 },
        )) as (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
    })

    const avatar = await provider.getContactAvatar({ sessionId: "team-1", phone: "5511999998888" })
    expect(avatar).toBe("https://media.d-api.cloud/nested.jpg")
  })

  it("returns null when the response has success false with NO_PROFILE_PICTURE", async () => {
    const provider = new DApiWhatsAppProvider({
      apiKey: "dapi_secret_123",
      fetchFn: (async () =>
        new Response(JSON.stringify({ success: false, code: "NO_PROFILE_PICTURE" }), {
          status: 200,
        })) as (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
    })

    const avatar = await provider.getContactAvatar({ sessionId: "team-1", phone: "5511999998888" })
    expect(avatar).toBeNull()
  })

  it("normalizes recipient phone and extracts messageId on sendText", async () => {
    let sentBody: Record<string, unknown> = {}
    const provider = new DApiWhatsAppProvider({
      apiKey: "dapi_secret_123",
      fetchFn: (async (_url, init) => {
        sentBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
        return new Response(JSON.stringify({ messageId: "msg-abc-123", status: "sent" }), {
          status: 200,
        })
      }) as (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
    })

    const result = await provider.sendText({
      sessionId: "team-1",
      to: "+55 (11) 98888-7777",
      text: "Olá!",
    })

    expect(sentBody.to).toBe("5511988887777")
    expect(result).toEqual({ messageId: "msg-abc-123", status: "sent" })
  })

  it("throws DApiProviderError when API key is missing", async () => {
    const prev = process.env.DAPI_API_KEY
    delete process.env.DAPI_API_KEY
    try {
      const provider = new DApiWhatsAppProvider({ apiKey: "" })
      await expect(provider.getQrCode("team-1")).rejects.toBeInstanceOf(DApiProviderError)
    } finally {
      if (prev !== undefined) process.env.DAPI_API_KEY = prev
    }
  })
})
