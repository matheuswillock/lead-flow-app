import { beforeEach, describe, expect, it, mock } from "bun:test"
import type { NextRequest } from "next/server"
import { Output } from "@/lib/output"

const access = mock(async (): Promise<unknown> => ({ access: { profileId: "op-1" } }))
const getHistory = mock(async () => new Output(true, [], [], { events: [], incompleteChannels: [] }))
const getProofUrl = mock(async () => new Output(true, [], [], { url: "https://storage.example.com/assinado" }))

mock.module("next/server", () => ({ NextResponse: Response, connection: async () => {} }))
mock.module("@/app/api/v1/backoffice/utils/getBackofficeAccess", () => ({ getBackofficeAccess: access }))
mock.module("@/app/api/useCases/backoffice/backofficeClientInvoicesComposition", () => ({
  backofficeClientInvoicesUseCase: { getHistory },
}))
mock.module("@/app/api/useCases/backoffice/backofficeInvoiceExternalPaymentComposition", () => ({
  backofficeInvoiceExternalPaymentUseCase: { getProofUrl },
}))
const { GET: getHistoryRoute } = await import("./route")
const { GET: getProofRoute } = await import("../../../payment-proofs/[fileName]/route")

const request = new Request("http://localhost/api") as unknown as NextRequest
const history = () => getHistoryRoute(request, { params: Promise.resolve({ id: "m-1", invoiceId: "renewal:r-1" }) })
const proof = () => getProofRoute(request, { params: Promise.resolve({ id: "m-1", fileName: "comprovante-1.pdf" }) })

beforeEach(() => {
  for (const spy of [access, getHistory, getProofUrl]) spy.mockClear()
})

describe("histórico da fatura e comprovante", () => {
  it("consulta o histórico da fatura do cliente da URL", async () => {
    expect((await history()).status).toBe(200)
    expect(getHistory).toHaveBeenCalledWith("m-1" as never, "renewal:r-1" as never)
  })

  it("responde 404 quando a fatura ou o comprovante não existe", async () => {
    getHistory.mockResolvedValueOnce(new Output(false, [], ["Fatura não encontrada"], null) as never)
    getProofUrl.mockResolvedValueOnce(new Output(false, [], ["Comprovante não encontrado"], null) as never)
    expect((await history()).status).toBe(404)
    expect((await proof()).status).toBe(404)
  })

  it("redireciona o comprovante para o link temporário", async () => {
    const response = await proof()
    expect(response.status).toBe(302)
    expect(response.headers.get("location")).toBe("https://storage.example.com/assinado")
  })

  it("não consulta nada sem acesso ao backoffice", async () => {
    access.mockImplementation(async () => ({ error: new Output(false, [], ["Acesso negado"], null), status: 403 }))
    expect((await history()).status).toBe(403)
    expect((await proof()).status).toBe(403)
    expect(getHistory).not.toHaveBeenCalled()
    expect(getProofUrl).not.toHaveBeenCalled()
  })
})
