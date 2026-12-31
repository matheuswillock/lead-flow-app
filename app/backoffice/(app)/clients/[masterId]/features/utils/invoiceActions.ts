import type { BackofficeClientInvoice } from "../context/BackofficeClientDetailsTypes"

/** Mesma regra da página de detalhe da fatura (`canRemoveCharge`): nunca para paga,
 * dispensada ou pago externamente; sempre para ação pendente sem cobrança ainda. */
export function canCancelInvoice(invoice: BackofficeClientInvoice): boolean {
  return (
    invoice.source !== "adhesion_external" &&
    invoice.source !== "external_payment" &&
    invoice.statusGroup !== "paid" &&
    invoice.status !== "WAIVED" &&
    (invoice.statusGroup === "upcoming" ||
      invoice.statusGroup === "overdue" ||
      invoice.source === "pending_action")
  )
}

/**
 * Baixa externa disponível para toda fatura pendente que tenha onde gravá-la: ação pendente, parcela
 * de adesão, compra, ordem de alteração ou cobrança Asaas sem registro (`asaas_unlinked`, ex.:
 * renovação recorrente). Faturas já regularizadas (`adhesion_external`/`external_payment`) e
 * cobranças de fluxos próprios (`externalPaymentOrigin` nulo) não mostram a ação.
 */
export function canMarkInvoicePaidExternally(
  invoice: Pick<
    BackofficeClientInvoice,
    "source" | "statusGroup" | "status" | "pendingActionId" | "externalPaymentOrigin"
  > & { deleted?: boolean }
): boolean {
  return (
    invoice.source !== "adhesion_external" &&
    invoice.source !== "external_payment" &&
    !invoice.deleted &&
    invoice.statusGroup !== "paid" &&
    invoice.status !== "WAIVED" &&
    invoice.status !== "CANCELED" &&
    invoice.status !== "FAILED" &&
    (invoice.source === "pending_action" ||
      Boolean(invoice.pendingActionId) ||
      Boolean(invoice.externalPaymentOrigin))
  )
}
