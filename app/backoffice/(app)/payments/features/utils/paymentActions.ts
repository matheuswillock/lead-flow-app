import type { BackofficePaymentItem } from "../services/IBackofficePaymentsService"

/** Mesma regra do servidor: só cobrança pendente ou vencida aceita a baixa externa. */
export function canMarkPaymentPaidExternally(payment: Pick<BackofficePaymentItem, "status">): boolean {
  return payment.status === "PENDING" || payment.status === "OVERDUE"
}
