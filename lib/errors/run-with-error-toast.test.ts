import { beforeEach, describe, expect, it, mock } from "bun:test"

const toastError = mock((_message: string) => undefined)
mock.module("@/components/smoothui/toast", () => ({ toast: { error: toastError } }))

const { runWithErrorToast } = await import("./run-with-error-toast")
const { PROCESSING_ERROR_MESSAGE } = await import("./processing-error")

describe("runWithErrorToast", () => {
  beforeEach(() => {
    toastError.mockClear()
  })

  it("devolve o valor e não mostra toast quando a ação dá certo", async () => {
    const result = await runWithErrorToast(async () => "ok")

    expect(result).toEqual({ ok: true, value: "ok" })
    expect(toastError).not.toHaveBeenCalled()
  })

  it("mostra só a mensagem genérica quando a ação falha, sem vazar o detalhe técnico", async () => {
    const technical = "Invalid `prisma.billingGracePayment.create()` invocation: Inconsistent column data"

    const result = await runWithErrorToast(async () => {
      throw new Error(technical)
    })

    expect(result).toEqual({ ok: false })
    expect(toastError).toHaveBeenCalledTimes(1)
    expect(toastError).toHaveBeenCalledWith(PROCESSING_ERROR_MESSAGE)
    expect(toastError.mock.calls[0][0]).not.toContain("prisma")
  })
})
