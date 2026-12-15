/** Âncora do webhook do Asaas para ordens de alteração de assinatura (idempotente por id da ordem). */
export const CHANGE_ORDER_EXTERNAL_REFERENCE_PREFIX = "subscription-change-order-"

export function buildChangeOrderExternalReference(orderId: string): string {
  return `${CHANGE_ORDER_EXTERNAL_REFERENCE_PREFIX}${orderId}`
}

export function parseChangeOrderExternalReference(externalReference: string): string | null {
  if (!externalReference.startsWith(CHANGE_ORDER_EXTERNAL_REFERENCE_PREFIX)) return null
  const id = externalReference.slice(CHANGE_ORDER_EXTERNAL_REFERENCE_PREFIX.length)
  return id || null
}
