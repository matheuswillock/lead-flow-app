import { beforeEach, describe, expect, it, mock } from "bun:test"
import type { NextRequest } from "next/server"
import { Output } from "@/lib/output"

const getBackofficeAccessMock = mock(async (): Promise<any> => ({
  access: {
    profileId: "op-1",
    backofficeUserId: "bo-1",
    backofficeEmail: "ops@corretorstudio.com",
    role: "manager",
  },
}))

const requireManagerAccessMock = mock((): any => null)

const markPaymentPaidExternallyMock = mock(
  async (..._args: unknown[]): Promise<Output> =>
    new Output(true, ["Cobrança marcada como paga externamente com sucesso"], [], { id: "bp-1" })
)

mock.module("@/app/api/v1/backoffice/utils/getBackofficeAccess", () => ({
  getBackofficeAccess: getBackofficeAccessMock,
}))

mock.module("@/app/api/v1/backoffice/utils/requireManagerAccess", () => ({
  requireManagerAccess: requireManagerAccessMock,
}))

mock.module("@/app/api/useCases/backoffice/backofficePaymentComposition", () => ({
  createBackofficePaymentUseCase: () => ({ markPaymentPaidExternally: markPaymentPaidExternallyMock }),
}))

const { POST } = await import("./route")

function makeRequest(body: unknown): NextRequest {
  return new Request("http://localhost:3000/api/v1/backoffice/payments/bp-1/external-payment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest
}

const params = { params: Promise.resolve({ id: "bp-1" }) }

describe("POST /api/v1/backoffice/payments/[id]/external-payment", () => {
  beforeEach(() => {
    getBackofficeAccessMock.mockClear()
    requireManagerAccessMock.mockClear()
    markPaymentPaidExternallyMock.mockClear()
  })

  it("nega sem acesso ao backoffice e sem permissão de gerente", async () => {
    getBackofficeAccessMock.mockImplementationOnce(async () => ({
      error: { errorMessages: ["Acesso negado"] },
      status: 403,
    }))
    expect((await POST(makeRequest({ reference: "PIX-1" }), params)).status).toBe(403)

    requireManagerAccessMock.mockImplementationOnce(() =>
      Response.json({ errorMessages: ["Acesso negado"] }, { status: 403 })
    )
    expect((await POST(makeRequest({ reference: "PIX-1" }), params)).status).toBe(403)
    expect(markPaymentPaidExternallyMock).not.toHaveBeenCalled()
  })

  it("rejeita referência vazia sem chamar o caso de uso", async () => {
    const res = await POST(makeRequest({ reference: "  " }), params)

    expect(res.status).toBe(400)
    expect(markPaymentPaidExternallyMock).not.toHaveBeenCalled()
  })

  it("repassa referência, comprovante e o operador ao caso de uso e responde 200", async () => {
    const res = await POST(
      makeRequest({ reference: " PIX-1 ", proofUrl: "https://cdn.example.com/r.pdf" }),
      params
    )

    expect(res.status).toBe(200)
    expect(markPaymentPaidExternallyMock).toHaveBeenCalledWith(
      "bp-1",
      { reference: "PIX-1", proofUrl: "https://cdn.example.com/r.pdf", paidAt: null },
      { profileId: "op-1", backofficeUserId: "bo-1", backofficeEmail: "ops@corretorstudio.com" }
    )
  })

  it("mapeia 'não encontrada' para 404 e demais recusas para 400", async () => {
    markPaymentPaidExternallyMock.mockImplementationOnce(
      async () => new Output(false, [], ["Cobrança não encontrada"], null)
    )
    expect((await POST(makeRequest({ reference: "PIX-1" }), params)).status).toBe(404)

    markPaymentPaidExternallyMock.mockImplementationOnce(
      async () => new Output(false, [], ["Esta cobrança já foi paga ou aplicada"], null)
    )
    expect((await POST(makeRequest({ reference: "PIX-1" }), params)).status).toBe(400)
  })
})
