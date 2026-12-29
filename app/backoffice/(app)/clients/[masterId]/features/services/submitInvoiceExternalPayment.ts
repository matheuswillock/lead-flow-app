import { API_CLIENT_BASE } from "@/lib/route-map"
import type { ExternalPaymentInput } from "../context/BackofficeClientDetailsTypes"

/** Registra a baixa externa. Vai em multipart porque o comprovante pode ser um arquivo. */
export async function submitInvoiceExternalPayment(
  masterId: string,
  invoiceId: string,
  input: ExternalPaymentInput
): Promise<{ message: string }> {
  const body = new FormData()
  body.set("reference", input.reference)
  if (input.proofFile) body.set("proof", input.proofFile)

  const response = await fetch(
    `${API_CLIENT_BASE}/backoffice/platform-users/${masterId}/invoices/${encodeURIComponent(invoiceId)}/external-payment`,
    { method: "POST", body }
  )
  const data = await response.json()

  if (!data.isValid) {
    throw new Error(data.errorMessages?.[0] ?? "Erro ao marcar a fatura como paga externamente")
  }
  return { message: data.successMessages?.[0] ?? "Fatura marcada como paga externamente com sucesso" }
}
