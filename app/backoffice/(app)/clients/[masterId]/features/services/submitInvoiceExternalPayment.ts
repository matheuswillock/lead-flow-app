import { API_CLIENT_BASE } from "@/lib/route-map"
import type { ExternalPaymentInput } from "../context/BackofficeClientDetailsTypes"

/** Nome no servidor de cada arquivo já enviado: tentar de novo depois de uma falha não reenvia. */
const uploadedProofs = new WeakMap<File, { masterId: string; fileName: string }>()

async function uploadProof(masterId: string, file: File): Promise<string> {
  const uploaded = uploadedProofs.get(file)
  if (uploaded?.masterId === masterId) return uploaded.fileName

  const body = new FormData()
  body.set("proof", file)
  const response = await fetch(`${API_CLIENT_BASE}/backoffice/platform-users/${masterId}/payment-proofs`, {
    method: "POST",
    body,
  })
  const data = await response.json().catch(() => null)
  if (!data?.isValid) {
    throw new Error(`${file.name}: ${data?.errorMessages?.[0] ?? "não foi possível enviar o comprovante"}`)
  }
  uploadedProofs.set(file, { masterId, fileName: data.result.fileName })
  return data.result.fileName
}

/** Envia todos antes de relatar a falha, para a nova tentativa mandar só os que faltam. */
async function uploadProofs(masterId: string, files: readonly File[]): Promise<string[]> {
  const uploads = await Promise.allSettled(files.map((file) => uploadProof(masterId, file)))
  return uploads.map((upload) => {
    if (upload.status === "rejected") throw upload.reason
    return upload.value
  })
}

/** Registra a baixa externa. Os comprovantes sobem antes, um por requisição, e seguem pelo nome. */
export async function submitInvoiceExternalPayment(
  masterId: string,
  invoiceId: string,
  input: ExternalPaymentInput
): Promise<{ message: string }> {
  const proofFileNames = await uploadProofs(masterId, input.proofFiles ?? [])
  const response = await fetch(
    `${API_CLIENT_BASE}/backoffice/platform-users/${masterId}/invoices/${encodeURIComponent(invoiceId)}/external-payment`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference: input.reference, proofFileNames }),
    }
  )
  const data = await response.json()

  if (!data.isValid) {
    throw new Error(data.errorMessages?.[0] ?? "Erro ao marcar a fatura como paga externamente")
  }
  return { message: data.successMessages?.[0] ?? "Fatura marcada como paga externamente com sucesso" }
}
