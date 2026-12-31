import { beforeEach, describe, expect, it, mock } from "bun:test"
import type { NextRequest } from "next/server"
import { Output } from "@/lib/output"

const access = mock(async (): Promise<unknown> => ({ access: { profileId: "op-1" } }))
const requireManager = mock((): Response | null => null)
const uploadProof = mock(async (_id: string, _file: File) => new Output(true, [], [], { fileName: "c-1.pdf" }))

mock.module("@/app/api/v1/backoffice/utils/getBackofficeAccess", () => ({ getBackofficeAccess: access }))
mock.module("@/app/api/v1/backoffice/utils/requireManagerAccess", () => ({ requireManagerAccess: requireManager }))
mock.module("@/app/api/useCases/backoffice/backofficeInvoiceExternalPaymentComposition", () => ({
  backofficeInvoiceExternalPaymentUseCase: { uploadProof },
}))

const { POST } = await import("./route")

function send(file?: File) {
  const body = new FormData()
  if (file) body.set("proof", file)
  const request = new Request("http://localhost/api", { method: "POST", body }) as unknown as NextRequest
  return POST(request, { params: Promise.resolve({ id: "m-1" }) })
}
const pdf = () => new File(["%PDF"], "recibo.pdf", { type: "application/pdf" })

beforeEach(() => uploadProof.mockClear())

describe("POST payment-proofs", () => {
  it("guarda o arquivo na pasta do cliente e devolve o nome", async () => {
    const response = await send(pdf())
    expect(response.status).toBe(201)
    expect((await response.json()).result).toEqual({ fileName: "c-1.pdf" })
    expect(uploadProof.mock.calls[0]?.[0]).toBe("m-1")
    expect(uploadProof.mock.calls[0]?.[1].size).toBe(4)
  })

  it("responde 400 sem arquivo ou com arquivo recusado", async () => {
    expect((await send()).status).toBe(400)
    expect(uploadProof).not.toHaveBeenCalled()
    uploadProof.mockResolvedValueOnce(new Output(false, [], ["O comprovante está vazio"], null) as never)
    expect((await send(pdf())).status).toBe(400)
  })

  it("não guarda nada sem acesso de gerente", async () => {
    requireManager.mockReturnValueOnce(Response.json({}, { status: 403 }))
    expect((await send(pdf())).status).toBe(403)
    access.mockResolvedValueOnce({ error: {}, status: 401 })
    expect((await send(pdf())).status).toBe(401)
    expect(uploadProof).not.toHaveBeenCalled()
  })
})
