/** Baixa externa de uma fatura (pagamento feito fora da plataforma), gravada pelo backoffice. */
export type ExternalPaymentRecord = {
  reference: string
  proofUrl: string | null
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
  return {
    reference,
    proofUrl: text(record.proofUrl) || null,
    operatorId: text(record.operatorId),
    paidAt,
  }
}

/** Mescla `externalPayment` ao JSON existente sem perder as demais chaves. */
export function withExternalPayment(
  json: unknown,
  externalPayment: ExternalPaymentRecord
): Record<string, unknown> {
  const base = json && typeof json === "object" && !Array.isArray(json) ? json : {}
  return { ...(base as Record<string, unknown>), externalPayment }
}

/**
 * `result` de uma falha ocorrida depois que a baixa pode ter sido gravada. O comprovante enviado não
 * pode ser apagado nesse caso: o registro já aponta para ele.
 */
export const EXTERNAL_PAYMENT_MAY_BE_RECORDED = Object.freeze({ externalPaymentMayBeRecorded: true as const })

export function mayHaveRecordedExternalPayment(result: unknown): boolean {
  return (
    typeof result === "object" &&
    result !== null &&
    (result as { externalPaymentMayBeRecorded?: unknown }).externalPaymentMayBeRecorded === true
  )
}
