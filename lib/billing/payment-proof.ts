import { API_CLIENT_BASE } from "@/lib/route-map"

/** Arquivo do comprovante de baixa externa. Um arquivo por requisição cabe no limite de corpo das funções (4,5 MB). */
export const PAYMENT_PROOF_MAX_BYTES = 4 * 1024 * 1024

/** Quantos comprovantes uma baixa externa aceita. */
export const PAYMENT_PROOF_MAX_FILES = 5

export const PAYMENT_PROOF_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const

export const PAYMENT_PROOF_ACCEPT = PAYMENT_PROOF_MIME_TYPES.join(",")

/** Mensagem de recusa do arquivo, ou `null` quando ele serve. Usada pela tela e pelo servidor. */
export function validatePaymentProof(file: { readonly size: number; readonly type: string }): string | null {
  if (file.size === 0) return "O comprovante está vazio"
  if (!PAYMENT_PROOF_MIME_TYPES.some((type) => type === file.type)) {
    return "Envie o comprovante em PDF, JPG, PNG ou WebP"
  }
  return file.size > PAYMENT_PROOF_MAX_BYTES ? "O comprovante deve ter no máximo 4 MB" : null
}

/** Endereço estável do comprovante no app; a rota confere o acesso e gera um link temporário. */
export function buildPaymentProofPath(masterProfileId: string, fileName: string): string {
  return `${API_CLIENT_BASE}/backoffice/platform-users/${masterProfileId}/payment-proofs/${encodeURIComponent(fileName)}`
}
