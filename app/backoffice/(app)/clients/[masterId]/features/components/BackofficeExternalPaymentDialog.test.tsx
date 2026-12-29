import { afterEach, describe, expect, mock, test } from "bun:test"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"

const toastError = mock(() => undefined)
const toastSuccess = mock(() => undefined)
mock.module("@/components/smoothui/toast", () => ({ toast: { error: toastError, success: toastSuccess } }))

const { BackofficeExternalPaymentDialog } = await import("./BackofficeExternalPaymentDialog")

function renderDialog(onConfirm = mock(async () => "Fatura baixada.")) {
  render(
    <BackofficeExternalPaymentDialog
      open
      invoiceLabel="#42"
      isSubmitting={false}
      onOpenChange={() => undefined}
      onConfirm={onConfirm}
    />,
  )
  return onConfirm
}

afterEach(() => {
  cleanup()
  toastError.mockClear()
  toastSuccess.mockClear()
})

describe("BackofficeExternalPaymentDialog", () => {
  test("referência vazia mostra o erro no campo, foca nele e não confirma", async () => {
    const onConfirm = renderDialog()

    fireEvent.click(screen.getByRole("button", { name: "Confirmar pagamento" }))

    const field = await screen.findByLabelText(/Referência/)
    expect(screen.getByRole("alert").textContent).toBe("Informe a referência do pagamento externo.")
    expect(field.getAttribute("aria-invalid")).toBe("true")
    expect(field.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id)
    expect(document.activeElement).toBe(field)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  test("URL de comprovante sem http(s) mostra o erro no campo e não confirma", async () => {
    const onConfirm = renderDialog()

    fireEvent.change(screen.getByLabelText(/Referência/), { target: { value: "PIX-1" } })
    fireEvent.change(screen.getByLabelText(/Comprovante/), { target: { value: "ftp://exemplo.com/recibo" } })
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pagamento" }))

    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("http:// ou https://"))
    expect(screen.getByLabelText(/Comprovante/).getAttribute("aria-invalid")).toBe("true")
    expect(onConfirm).not.toHaveBeenCalled()
  })

  test("com referência válida confirma com o comprovante opcional ausente (Enter envia o formulário)", async () => {
    const onConfirm = renderDialog()

    fireEvent.change(screen.getByLabelText(/Referência/), { target: { value: " PIX-1 " } })
    fireEvent.submit(screen.getByLabelText(/Referência/).closest("form") as HTMLFormElement)

    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({ reference: "PIX-1", proofUrl: null }))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Fatura baixada."))
  })

  describe("com envio de arquivo", () => {
    function renderWithFile() {
      const onConfirm = mock(async () => "Fatura baixada.")
      render(
        <BackofficeExternalPaymentDialog
          open
          acceptsProofFile
          invoiceLabel="#42"
          isSubmitting={false}
          onOpenChange={() => undefined}
          onConfirm={onConfirm}
        />,
      )
      fireEvent.change(screen.getByLabelText(/Referência/), { target: { value: "TED-1" } })
      return onConfirm
    }

    test("envia o arquivo escolhido junto da referência", async () => {
      const onConfirm = renderWithFile()
      const proofFile = new File(["%PDF"], "recibo.pdf", { type: "application/pdf" })

      fireEvent.change(screen.getByLabelText(/Comprovante/), { target: { files: [proofFile] } })
      fireEvent.click(screen.getByRole("button", { name: "Confirmar pagamento" }))

      await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({ reference: "TED-1", proofUrl: null, proofFile }))
    })

    test("arquivo de tipo não aceito mostra o erro no campo e não confirma", async () => {
      const onConfirm = renderWithFile()
      const proofFile = new File(["x"], "recibo.txt", { type: "text/plain" })

      fireEvent.change(screen.getByLabelText(/Comprovante/), { target: { files: [proofFile] } })
      fireEvent.click(screen.getByRole("button", { name: "Confirmar pagamento" }))

      await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("PDF, JPG, PNG ou WebP"))
      expect(onConfirm).not.toHaveBeenCalled()
    })
  })
})
