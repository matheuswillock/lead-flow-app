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

const markPaidExternallyMock = mock(
  async (): Promise<Output> =>
    new Output(true, ["Fatura marcada como paga externamente com sucesso"], [], {
      id: "pending-action-pa-1",
    })
)

mock.module("@/app/api/v1/backoffice/utils/getBackofficeAccess", () => ({
  getBackofficeAccess: getBackofficeAccessMock,
}))

mock.module("@/app/api/v1/backoffice/utils/requireManagerAccess", () => ({
  requireManagerAccess: requireManagerAccessMock,
}))

mock.module("@/app/api/useCases/backoffice/backofficeInvoiceExternalPaymentComposition", () => ({
  backofficeInvoiceExternalPaymentUseCase: { markPaid: markPaidExternallyMock },
}))

const { POST } = await import("./route")

function makeRequest(body: unknown): NextRequest {
  return new Request(
    "http://localhost:3000/api/v1/backoffice/platform-users/master-1/invoices/pending-action-pa-1/external-payment",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  ) as unknown as NextRequest
}

describe("POST /api/v1/backoffice/platform-users/[id]/invoices/[invoiceId]/external-payment", () => {
  beforeEach(() => {
    getBackofficeAccessMock.mockClear()
    requireManagerAccessMock.mockClear()
    markPaidExternallyMock.mockClear()
  })

  it("rejeita quando referência não é informada", async () => {
    const res = await POST(makeRequest({ reference: "  " }), {
      params: Promise.resolve({ id: "master-1", invoiceId: "pending-action-pa-1" }),
    })

    expect(res.status).toBe(400)
    expect(markPaidExternallyMock).not.toHaveBeenCalled()
  })

  it("nega a baixa sem permissão de gerente, para qualquer origem de fatura", async () => {
    for (const invoiceId of [
      "pending-action-pa-1",
      "pay_asaas_123",
      "external-payment:platform-purchase:pur-1",
    ]) {
      requireManagerAccessMock.mockImplementationOnce(() =>
        Response.json({ errorMessages: ["Acesso negado"] }, { status: 403 })
      )

      const res = await POST(makeRequest({ reference: "PIX-01" }), {
        params: Promise.resolve({ id: "master-1", invoiceId }),
      })

      expect(res.status).toBe(403)
    }
    expect(markPaidExternallyMock).not.toHaveBeenCalled()
  })

  it("repassa o id da cobrança Asaas (compra, ordem ou parcela) ao caso de uso e mapeia 'não encontrada' para 404", async () => {
    markPaidExternallyMock.mockImplementationOnce(
      async () => new Output(false, [], ["Fatura não encontrada"], null)
    )

    const res = await POST(makeRequest({ reference: "PIX-01" }), {
      params: Promise.resolve({ id: "master-1", invoiceId: "pay_asaas_123" }),
    })

    expect(res.status).toBe(404)
    expect(markPaidExternallyMock).toHaveBeenCalledWith(
      "master-1",
      "pay_asaas_123",
      { reference: "PIX-01", proofFile: null, proofUrl: null, paidAt: null },
      expect.objectContaining({ profileId: "op-1" })
    )
  })

  it("chama useCase e retorna 200 em sucesso", async () => {
    const res = await POST(
      makeRequest({ reference: "PIX-01", proofUrl: "https://example.com/recibo.png" }),
      {
        params: Promise.resolve({ id: "master-1", invoiceId: "pending-action-pa-1" }),
      }
    )

    expect(res.status).toBe(200)
    expect(markPaidExternallyMock).toHaveBeenCalledWith(
      "master-1",
      "pending-action-pa-1",
      { reference: "PIX-01", proofFile: null, proofUrl: "https://example.com/recibo.png", paidAt: null },
      {
        profileId: "op-1",
        backofficeUserId: "bo-1",
        backofficeEmail: "ops@corretorstudio.com",
      }
    )
  })

  it("recebe o comprovante em multipart e o entrega ao caso de uso", async () => {
    const form = new FormData()
    form.set("reference", " PIX-02 ")
    form.set("proof", new File(["%PDF-1.7"], "recibo.pdf", { type: "application/pdf" }))
    const request = new Request("http://localhost:3000/external-payment", { method: "POST", body: form })

    const res = await POST(request as unknown as NextRequest, {
      params: Promise.resolve({ id: "master-1", invoiceId: "renewal:r-1" }),
    })

    expect(res.status).toBe(200)
    const [, invoiceId, input] = markPaidExternallyMock.mock.calls[0] as unknown as [
      string,
      string,
      { reference: string; proofFile: File },
    ]
    expect(invoiceId).toBe("renewal:r-1")
    expect(input.reference).toBe("PIX-02")
    expect(input.proofFile.type).toBe("application/pdf")
    expect(input.proofFile.size).toBe(8)
  })
})
