import { afterEach, describe, expect, it, spyOn } from "bun:test"
import { submitInvoiceExternalPayment } from "./submitInvoiceExternalPayment"

const fetchSpy = spyOn(globalThis, "fetch")
afterEach(() => fetchSpy.mockReset())

const pdf = (name: string) => new File(["%PDF"], name, { type: "application/pdf" })

describe("submitInvoiceExternalPayment", () => {
  it("envia um arquivo por requisição e, ao tentar de novo, só o que faltou", async () => {
    let refuse = "b.pdf"
    const uploads: string[] = []
    const settlements: unknown[] = []
    fetchSpy.mockImplementation((async (url: string, init: RequestInit) => {
      if (!url.endsWith("/payment-proofs")) {
        settlements.push(JSON.parse(String(init.body)))
        return Response.json({ isValid: true, successMessages: ["Baixada"] })
      }
      const file = (init.body as FormData).get("proof") as File
      uploads.push(file.name)
      return file.name === refuse
        ? Response.json({ isValid: false, errorMessages: ["Falha no envio"] })
        : Response.json({ isValid: true, result: { fileName: `srv-${file.name}` } })
    }) as never)
    const input = { reference: "TED-1", proofFiles: [pdf("a.pdf"), pdf("b.pdf"), pdf("c.pdf")] }

    await expect(submitInvoiceExternalPayment("m-1", "renewal:r-1", input)).rejects.toThrow("b.pdf: Falha no envio")
    expect(settlements).toEqual([])

    refuse = ""
    expect(await submitInvoiceExternalPayment("m-1", "renewal:r-1", input)).toEqual({ message: "Baixada" })
    expect(uploads).toEqual(["a.pdf", "b.pdf", "c.pdf", "b.pdf"])
    expect(settlements).toEqual([
      { reference: "TED-1", proofFileNames: ["srv-a.pdf", "srv-b.pdf", "srv-c.pdf"] },
    ])
  })
})
