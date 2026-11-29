import type { AsaasAccountId } from "@/lib/asaas"
import type { ExternalPaymentRecord } from "@/lib/billing/external-payment"
import { Output } from "@/lib/output"
import type { ResolvedExternalPaymentOrigin } from "@/app/api/shared/billing/externalPaymentInvoice"
import type { ExternalPaymentUseCaseDeps } from "./markInvoicePaidExternally"

const ALREADY_PAID = "Esta fatura já foi paga ou aplicada"
const ONLY_PENDING = "Apenas faturas pendentes podem ser marcadas como pagas externamente"
const NOT_FOUND = "Fatura não encontrada"

type PendingChargeStatus = "ok" | "paid" | "closed"

function classifyPending(status: string): PendingChargeStatus {
  if (status === "paid" || status === "applied") return "paid"
  return status === "pending" || status === "awaiting_payment" ? "ok" : "closed"
}

function refuse(status: PendingChargeStatus): Output | null {
  if (status === "paid") return new Output(false, [], [ALREADY_PAID], null)
  if (status === "closed") return new Output(false, [], [ONLY_PENDING], null)
  return null
}

type LinkedPaymentInput = {
  resolved: ResolvedExternalPaymentOrigin
  paymentId: string
  account: AsaasAccountId
  masterProfileId: string
  externalPayment: ExternalPaymentRecord
  deps: ExternalPaymentUseCaseDeps
}

/**
 * Baixa externa de cobranças do Asaas ligadas a compra de plataforma, ordem de alteração de
 * assinatura ou parcela de adesão (as ligadas a ação pendente seguem o fluxo principal).
 * Cobrança aberta é cancelada no Asaas antes da baixa.
 */
export async function markLinkedPaymentExternally(input: LinkedPaymentInput): Promise<Output> {
  const { resolved, paymentId, account, deps } = input
  if (!resolved.ownerId) return new Output(false, [], [NOT_FOUND], null)

  if (resolved.origin === "adhesion_installment") {
    return markAdhesionInstallment(input, resolved.ownerId)
  }

  const precheck =
    resolved.origin === "platform_purchase"
      ? await precheckPurchase(input, resolved.ownerId)
      : await precheckChangeOrder(input, resolved.ownerId)
  if (precheck) return precheck

  const legacyGate = deps.guardLegacyInvoiceWrite(account)
  if (legacyGate) return legacyGate
  const cancelled = await deps.cancelAsaasPayment(paymentId, account)
  if (!cancelled.ok) return new Output(false, [], [cancelled.error], null)

  return resolved.origin === "platform_purchase"
    ? deps.applyPlatformPurchaseExternalPayment({
        purchaseId: resolved.ownerId,
        asaasPaymentId: paymentId,
        account,
        externalPayment: input.externalPayment,
      })
    : deps.applyChangeOrderExternalPayment({
        orderId: resolved.ownerId,
        masterProfileId: input.masterProfileId,
        asaasPaymentId: paymentId,
        account,
        externalPayment: input.externalPayment,
      })
}

async function precheckPurchase(input: LinkedPaymentInput, purchaseId: string): Promise<Output | null> {
  const purchase = await input.deps.findPlatformPurchase(purchaseId)
  if (!purchase) return new Output(false, [], [NOT_FOUND], null)
  if (purchase.asaasPaymentId && purchase.asaasPaymentId !== input.paymentId) {
    return new Output(false, [], [NOT_FOUND], null)
  }
  return refuse(classifyPending(purchase.status))
}

async function precheckChangeOrder(input: LinkedPaymentInput, orderId: string): Promise<Output | null> {
  const order = await input.deps.findChangeOrder(orderId)
  if (!order || order.masterProfileId !== input.masterProfileId) {
    return new Output(false, [], [NOT_FOUND], null)
  }
  if (order.asaasPaymentId !== input.paymentId || order.asaasAccount !== input.account) {
    return new Output(false, [], [NOT_FOUND], null)
  }
  return refuse(classifyPending(order.status))
}

async function markAdhesionInstallment(input: LinkedPaymentInput, adhesionId: string): Promise<Output> {
  const legacyGate = input.deps.guardLegacyInvoiceWrite(input.account)
  if (legacyGate) return legacyGate

  const result = await input.deps.applyAdhesionInstallmentExternalPayment({
    adhesionId,
    asaasPaymentId: input.paymentId,
    externalPayment: input.externalPayment,
    cancelCharge: () => input.deps.cancelAsaasPayment(input.paymentId, input.account),
  })
  if (!result.ok) return new Output(false, [], [result.error], null)
  return new Output(true, ["Parcela da adesão marcada como paga externamente"], [], {
    adhesionId,
    externalPayment: input.externalPayment,
  })
}
