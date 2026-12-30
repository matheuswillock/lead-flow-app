/** Baixa externa de uma fatura (pagamento feito fora da plataforma), gravada pelo backoffice. */
export type ExternalPaymentRecord = {
  reference: string
  proofUrl: string | null
  /** Comprovantes além do primeiro; ausente quando há no máximo um. */
  additionalProofUrls?: string[]
  operatorId: string
  paidAt: string
}

/** Lê o registro de baixa externa de um JSON (payload, metadata ou ledger); `null` se ausente ou incompleto. */
export function readExternalPaymentRecord(value: unknown): ExternalPaymentRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const text = (field: unknown) => (typeof field === "string" ? field.trim() : "")
  const reference = text(record.reference)
  const paidAt = text(record.paidAt)
  if (!reference || !paidAt) return null
  const additionalProofUrls = Array.isArray(record.additionalProofUrls)
    ? record.additionalProofUrls.map(text).filter(Boolean)
    : []
  return {
    reference,
    proofUrl: text(record.proofUrl) || null,
    ...(additionalProofUrls.length > 0 ? { additionalProofUrls } : {}),
    operatorId: text(record.operatorId),
    paidAt,
  }
}

/** Todos os comprovantes da baixa, na ordem em que foram anexados. */
export function listProofUrls(record: Pick<ExternalPaymentRecord, "proofUrl" | "additionalProofUrls">): string[] {
  return [...(record.proofUrl ? [record.proofUrl] : []), ...(record.additionalProofUrls ?? [])]
}

/** Mescla `externalPayment` ao JSON existente sem perder as demais chaves. */
export function withExternalPayment(
  json: unknown,
  externalPayment: ExternalPaymentRecord
): Record<string, unknown> {
  const base = json && typeof json === "object" && !Array.isArray(json) ? json : {}
  return { ...(base as Record<string, unknown>), externalPayment }
}
