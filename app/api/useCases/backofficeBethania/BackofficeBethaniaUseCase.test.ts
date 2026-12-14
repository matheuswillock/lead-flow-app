import { describe, expect, it, mock } from "bun:test"
mock.module("server-only", () => ({}))
const { BackofficeBethaniaUseCase } = await import("./BackofficeBethaniaUseCase")

function setup(senderUrl: string | undefined = "http://127.0.0.1:8787") {
  const repository = {
    getGlobalPause: mock(async () => true),
    listEventControls: mock(async () => [{ eventType: "agenda.daily_0700", paused: true }]),
    setGlobalPause: mock(async () => undefined),
    setEventPause: mock(async () => undefined),
    getSenderConfig: mock(async () => (senderUrl ? { webhookUrl: senderUrl, hasSigningSecret: true } : null)),
    getSenderSecret: mock(async (): Promise<string | null> => "persisted-secret-hex"),
    upsertSenderConfig: mock(async (input: { webhookUrl: string; actorProfileId: string }) => input),
    upsertSenderSecret: mock(async () => undefined),
    listLogs: mock(async () => ({
      rows: [
        {
          id: "l1",
          eventType: "agenda.daily_0700",
          status: "failed",
          errorCode: "X",
          createdAt: new Date(0),
          attempts: 3,
          phone: "+15551234567",
          message: "secret",
        },
      ],
      total: 1,
    })),
  }
  const fetcher = mock(async () => new Response("ok", { status: 200 }))
  const useCase = new BackofficeBethaniaUseCase(repository as any, { fetcher: fetcher as any, timeoutMs: 10 })
  return { useCase, repository, fetcher }
}

describe("BackofficeBethaniaUseCase", () => {
  it("returns fixed event descriptions, pause states, and safe configured sender URL", async () => {
    const { useCase } = setup()
    const result = await useCase.getOverview()
    expect(result.paused).toBe(true)
    expect(result.events).toHaveLength(4)
    expect(result.events.map((event) => event.eventType)).toEqual([
      "schedule.created_or_rescheduled", "agenda.daily_0700", "meeting.follow_up_1h", "agenda.overdue_1500",
    ])
    expect(result.events[1].paused).toBe(true)
    expect(result.sender.webhookUrl).toBe("http://127.0.0.1:8787/")
    expect(result.sender.health).toBe("healthy")
  })

  it("fails closed for malformed sender URL and never calls fetch", async () => {
    const { useCase, fetcher } = setup("file:///etc/passwd")
    const result = await useCase.getOverview()
    expect(result.sender.health).toBe("unconfigured")
    expect(fetcher).not.toHaveBeenCalled()
  })

  it("updates a validated global or event pause with actor ID", async () => {
    const { useCase, repository } = setup()
    await useCase.setPause({ scope: "event", eventType: "agenda.daily_0700", paused: true, actorProfileId: "actor-1" })
    expect(repository.setEventPause).toHaveBeenCalledWith({
      eventType: "agenda.daily_0700",
      paused: true,
      actorProfileId: "actor-1",
    })
    expect(await useCase.setPause({ scope: "event", eventType: "invalid", paused: true, actorProfileId: "actor-1" })).toBe(false)
  })

  it("returns paginated filtered logs without recipient, phone, message, or payload", async () => {
    const { useCase, repository } = setup()
    const result = await useCase.listLogs({ eventType: "agenda.daily_0700", status: "failed", page: 2, pageSize: 10 })
    expect(repository.listLogs).toHaveBeenCalledWith({
      eventType: "agenda.daily_0700",
      status: "failed",
      skip: 10,
      take: 10,
    })
    expect(result.total).toBe(1)
    expect(JSON.stringify(result)).not.toMatch(/15551234567|secret|recipient|phone|payload/)
  })

  it("queries only sender healthz with an abort timeout", async () => {
    const { useCase, fetcher } = setup()
    await useCase.getOverview()
    expect(fetcher).toHaveBeenCalledWith("http://127.0.0.1:8787/healthz", expect.objectContaining({ method: "GET", signal: expect.any(AbortSignal) }))
  })

  it("accepts a public HTTPS origin configured in backoffice without a static origin allowlist", async () => {
    const { repository } = setup()
    const lookupHost = mock(async () => [{ address: "8.8.8.8", family: 4 }])
    const useCase = new BackofficeBethaniaUseCase(repository as any, {
      nodeEnv: "production",
      lookupHost,
    })

    await useCase.setSenderUrl({ webhookUrl: "https://bethania.example.net/", actorProfileId: "actor-1" })

    expect(lookupHost).toHaveBeenCalledWith("bethania.example.net")
    expect(repository.upsertSenderConfig).toHaveBeenCalledWith({
      webhookUrl: "https://bethania.example.net/",
      actorProfileId: "actor-1",
    })
  })

  it("still rejects a backoffice origin resolving to a private address", async () => {
    const { repository } = setup()
    const lookupHost = mock(async () => [{ address: "10.0.0.8", family: 4 }])
    const useCase = new BackofficeBethaniaUseCase(repository as any, {
      nodeEnv: "production",
      lookupHost,
    })

    await expect(useCase.setSenderUrl({
      webhookUrl: "https://bethania.example.net/",
      actorProfileId: "actor-1",
    })).rejects.toThrow("URL do conector não permitida")

    expect(repository.upsertSenderConfig).not.toHaveBeenCalled()
  })

  it("loads the public HTTPS origin persisted by backoffice without a static origin allowlist", async () => {
    const { repository } = setup("https://bethania.example.net/")
    const lookupHost = mock(async () => [{ address: "8.8.8.8", family: 4 }])
    const useCase = new BackofficeBethaniaUseCase(repository as any, {
      nodeEnv: "production",
      lookupHost,
    })

    await expect(useCase.getConfiguredSenderUrl()).resolves.toBe("https://bethania.example.net/")
    expect(lookupHost).toHaveBeenCalledWith("bethania.example.net")
  })

  it("returns overview data through the standard Output contract", async () => {
    const { useCase } = setup()
    const output = await useCase.execute({ operation: "overview" })
    expect(output.isValid).toBe(true)
    expect(output.result.paused).toBe(true)
    expect(output.result.events).toHaveLength(4)
  })

  it("returns a client error Output for an invalid pause event", async () => {
    const { useCase } = setup()
    const output = await useCase.execute({
      operation: "set-pause",
      scope: "event",
      eventType: "invalid",
      paused: true,
      actorProfileId: "actor-1",
    })
    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toEqual(["Evento inválido"])
    expect(output.result).toEqual({ status: 400 })
  })

  it("requires explicit confirmation before replacing an existing HMAC secret", async () => {
    const { useCase, repository } = setup()
    const output = await useCase.execute({ operation: "generate-sender-secret", actorProfileId: "actor-1" })

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toEqual(["Confirme a rotação da chave HMAC ativa."])
    expect(output.result).toEqual({ status: 409, confirmationRequired: true })
    expect(repository.upsertSenderSecret).not.toHaveBeenCalled()
  })

  it("does not treat an environment-only HMAC key as configured", async () => {
    const { useCase, repository } = setup()
    repository.getSenderSecret.mockResolvedValueOnce(null)
    const previous = process.env.BETHANIA_SENDER_SECRET
    process.env.BETHANIA_SENDER_SECRET = "legacy-environment-secret"
    try {
      await expect(useCase.getConfiguredSenderSecret()).resolves.toBeNull()
    } finally {
      if (previous === undefined) delete process.env.BETHANIA_SENDER_SECRET
      else process.env.BETHANIA_SENDER_SECRET = previous
    }
  })

  it("reports a stored but undecryptable HMAC key as present so the UI asks for rotation confirmation", async () => {
    const { useCase, repository } = setup()
    repository.getSenderSecret.mockResolvedValue(null)

    const overview = await useCase.getOverview()

    expect(overview.sender.hasSigningSecret).toBe(true)
  })

  it("generates and persists an HMAC signing secret without exposing it in overview", async () => {
    const { repository } = setup()
    const useCase = new BackofficeBethaniaUseCase(repository as any, {
      randomSecret: () => "a".repeat(64),
    })

    const generated = await useCase.execute({ operation: "generate-sender-secret", actorProfileId: "actor-1", confirmRotation: true })
    expect(generated.isValid).toBe(true)
    expect(generated.result).toEqual({ generated: true, signingSecret: "a".repeat(64) })
    expect(repository.upsertSenderSecret).toHaveBeenCalledWith({
      signingSecret: "a".repeat(64),
      actorProfileId: "actor-1",
    })

    const overview = await useCase.getOverview()
    expect(overview.sender.hasSigningSecret).toBe(true)
    expect(JSON.stringify(overview)).not.toContain("persisted-secret-hex")
  })

  it("verifies HTTPS and /healthz returning {\"status\":\"ok\"}", async () => {
    const { repository } = setup("https://bethania.corretorstudio.com/")
    const fetcher = mock(async () => new Response(JSON.stringify({ status: "ok" }), { status: 200 }))
    const useCase = new BackofficeBethaniaUseCase(repository as any, {
      nodeEnv: "production",
      lookupHost: async () => [{ address: "8.8.8.8", family: 4 }],
      fetcher: fetcher as any,
    })

    const result = await useCase.verifySenderHealth()
    expect(result).toEqual({
      ok: true,
      httpsValid: true,
      healthOk: true,
      health: "healthy",
      webhookUrl: "https://bethania.corretorstudio.com/",
      message: 'HTTPS válido e /healthz respondeu {"status":"ok"}; HMAC e envio não foram testados.',
    })
  })

  it("reports unhealthy when /healthz does not return {\"status\":\"ok\"}", async () => {
    const { repository } = setup("https://bethania.corretorstudio.com/")
    const fetcher = mock(async () => new Response(JSON.stringify({ status: "error" }), { status: 200 }))
    const useCase = new BackofficeBethaniaUseCase(repository as any, {
      nodeEnv: "production",
      lookupHost: async () => [{ address: "8.8.8.8", family: 4 }],
      fetcher: fetcher as any,
    })

    const result = await useCase.verifySenderHealth()
    expect(result.ok).toBe(false)
    expect(result.healthOk).toBe(false)
    expect(result.health).toBe("unhealthy")
  })
})
