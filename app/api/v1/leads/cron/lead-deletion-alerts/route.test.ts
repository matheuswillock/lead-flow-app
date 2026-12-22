import { beforeEach, describe, expect, it, mock } from "bun:test"

// RED: a rota ainda nao existe. Testa so o contrato HTTP do cron (segredo e resposta).

const processMock = mock(async () => ({ sent: 2, failed: 0 }))

mock.module("next/server", () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number; headers?: Record<string, string> }) => ({
      body,
      status: init?.status ?? 200,
    }),
  },
  connection: async () => {},
}))

mock.module("@/app/api/services/leads/leadDeletionAlerts", () => ({
  processLeadDeletionAlerts: processMock,
}))

mock.module("@/app/api/lib/cron/withCronAudit", () => ({
  withCronAudit: async (_config: unknown, handler: () => Promise<unknown>) => handler(),
}))

mock.module("@/app/api/lib/cron/cronSlackCallback", () => ({
  getDefaultCronSlackCallback: () => undefined,
}))

const { GET } = await import("./route")

function makeRequest(headers: Record<string, string> = {}) {
  return {
    headers: { get: (key: string) => headers[key.toLowerCase()] ?? null },
  } as unknown as import("next/server").NextRequest
}

describe("GET /api/v1/leads/cron/lead-deletion-alerts", () => {
  beforeEach(() => {
    processMock.mockClear()
    process.env.CRON_SECRET = "test-secret"
  })

  it("sem CRON_SECRET configurado responde 401 e não processa", async () => {
    delete process.env.CRON_SECRET
    const response = (await GET(makeRequest({ authorization: "Bearer test-secret" }))) as { status: number }

    expect(response.status).toBe(401)
    expect(processMock).not.toHaveBeenCalled()
  })

  it("sem Authorization responde 401 e não processa", async () => {
    const response = (await GET(makeRequest())) as { status: number }

    expect(response.status).toBe(401)
    expect(processMock).not.toHaveBeenCalled()
  })

  it("com segredo errado responde 401 e não processa", async () => {
    const response = (await GET(makeRequest({ authorization: "Bearer errado" }))) as { status: number }

    expect(response.status).toBe(401)
    expect(processMock).not.toHaveBeenCalled()
  })

  it("com segredo correto processa as entregas pendentes e responde 200", async () => {
    const response = (await GET(makeRequest({ authorization: "Bearer test-secret" }))) as unknown as {
      status: number
      body: { isValid: boolean; result: { sent: number; failed: number } }
    }

    expect(response.status).toBe(200)
    expect(processMock).toHaveBeenCalledTimes(1)
    expect(response.body.isValid).toBe(true)
    expect(response.body.result).toEqual({ sent: 2, failed: 0 })
  })
})
