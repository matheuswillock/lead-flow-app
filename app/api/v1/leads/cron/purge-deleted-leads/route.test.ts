import { beforeEach, describe, expect, it, mock } from "bun:test"
import { Output } from "@/lib/output"

const runMock = mock(async () => new Output(true, ["1 lead(s) purgado(s)"], [], { purgedLeads: 1 }))

mock.module("next/server", () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({ body, status: init?.status ?? 200 }),
  },
  connection: async () => {},
}))

mock.module("@/app/api/useCases/leads/purgeDeletedLeadsComposition", () => ({
  purgeDeletedLeadsUseCase: { run: runMock },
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

describe("GET /api/v1/leads/cron/purge-deleted-leads", () => {
  beforeEach(() => {
    runMock.mockClear()
    process.env.CRON_SECRET = "test-secret"
  })

  it("sem CRON_SECRET configurado responde 401 e não purga", async () => {
    delete process.env.CRON_SECRET
    const response = (await GET(makeRequest({ authorization: "Bearer test-secret" }))) as { status: number }

    expect(response.status).toBe(401)
    expect(runMock).not.toHaveBeenCalled()
  })

  it("sem Authorization responde 401 e não purga", async () => {
    const response = (await GET(makeRequest())) as { status: number }

    expect(response.status).toBe(401)
    expect(runMock).not.toHaveBeenCalled()
  })

  it("com segredo errado responde 401 e não purga", async () => {
    const response = (await GET(makeRequest({ authorization: "Bearer errado" }))) as { status: number }

    expect(response.status).toBe(401)
    expect(runMock).not.toHaveBeenCalled()
  })

  it("com segredo correto executa a purga e responde 200", async () => {
    const response = (await GET(makeRequest({ authorization: "Bearer test-secret" }))) as unknown as {
      status: number
      body: { isValid: boolean; result: { purgedLeads: number } }
    }

    expect(response.status).toBe(200)
    expect(runMock).toHaveBeenCalledTimes(1)
    expect(response.body.isValid).toBe(true)
    expect(response.body.result).toEqual({ purgedLeads: 1 })
  })
})
