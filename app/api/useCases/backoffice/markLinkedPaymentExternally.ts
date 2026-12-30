import type { AsaasAccountId } from "@/lib/asaas"
import type { ExternalPaymentRecord } from "@/lib/billing/external-payment"
import { Output } from "@/lib/output"
import type { ResolvedExternalPaymentOrigin } from "@/app/api/shared/billing/externalPaymentInvoice"
import type { ExternalPaymentAsaasItem, ExternalPaymentUseCaseDeps } from "./markInvoicePaidExternally"
import {
  buildChangeOrderSale,
  buildChargeSale,
  buildPlatformPurchaseSale,
} from "./externalPaymentSaleNotification"

const ALREADY_PAID = "Esta fatura já foi paga ou aplicada"
const ONLY_PENDING = "Apenas faturas pendentes podem ser marcadas como pagas externamente"
const NOT_FOUND = "Fatura não encontrada"
const OPEN_ASAAS_STATUSES = new Set(["PENDING", "AWAITING_RISK_ANALYSIS", "OVERDUE"])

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
  /** Cobrança lida no Asaas; só a baixa de cobrança sem registro local usa os dados dela. */
  payment: ExternalPaymentAsaasItem
  account: AsaasAccountId
  masterProfileId: string
  masterEmail: string
  externalPayment: ExternalPaymentRecord
  deps: ExternalPaymentUseCaseDeps
}

/**
 * Baixa externa de cobranças do Asaas ligadas a compra de plataforma, ordem de alteração de
 * assinatura, parcela de adesão ou sem registro local (as ligadas a ação pendente seguem o fluxo
 * principal). Cobrança aberta é cancelada no Asaas antes da baixa; a venda é notificada como no webhook.
 */
export async function markLinkedPaymentExternally(input: LinkedPaymentInput): Promise<Output> {
  const { resolved, paymentId, account, deps } = input
  if (resolved.origin === "asaas_unlinked") return markUnlinkedCharge(input)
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

  const ownerId = resolved.ownerId
  const sale = { buyerEmail: input.masterEmail, paidAt: input.externalPayment.paidAt }
  if (resolved.origin === "platform_purchase") {
    const applied = await deps.applyPlatformPurchaseExternalPayment({
      purchaseId: ownerId,
      asaasPaymentId: paymentId,
      account,
      externalPayment: input.externalPayment,
    })
    if (applied.isValid) {
      await deps.notifySale(
        buildPlatformPurchaseSale({ ...sale, asaasPaymentId: paymentId, purchaseId: ownerId, details: applied.result })
      )
    }
    return applied
  }

  const applied = await deps.applyChangeOrderExternalPayment({
    orderId: ownerId,
    masterProfileId: input.masterProfileId,
    asaasPaymentId: paymentId,
    account,
    externalPayment: input.externalPayment,
  })
  if (applied.isValid) {
    await deps.notifySale(
      buildChangeOrderSale({ ...sale, asaasPaymentId: paymentId, orderId: ownerId, result: applied.result })
    )
  }
  return applied
}

/**
 * Cobrança do Asaas sem registro local (ex.: renovação recorrente): grava a baixa em
 * `InvoiceExternalPayment`, avança a vigência da assinatura na renovação e cancela a cobrança
 * aberta no Asaas dentro da mesma transação (falha no cancelamento desfaz a baixa).
 */
async function markUnlinkedCharge(input: LinkedPaymentInput): Promise<Output> {
  const { payment, paymentId, account, deps, externalPayment } = input
  if (!OPEN_ASAAS_STATUSES.has(String(payment.status ?? ""))) {
    return new Output(false, [], [ONLY_PENDING], null)
  }
  const legacyGate = deps.guardLegacyInvoiceWrite(account)
  if (legacyGate) return legacyGate

  const isRenewal = Boolean(payment.subscription)
  const amount = Number(payment.value ?? 0)
  const registered = await deps.registerAsaasChargeExternalPayment({
    profileId: input.masterProfileId,
    asaasPaymentId: paymentId,
    asaasAccount: account,
    asaasSubscriptionId: payment.subscription ?? null,
    amount,
    dueDate: payment.dueDate ? new Date(payment.dueDate) : null,
    description: payment.description ?? null,
    reference: externalPayment.reference,
    proofUrl: externalPayment.proofUrl,
    additionalProofUrls: externalPayment.additionalProofUrls ?? [],
    operatorId: externalPayment.operatorId,
    paidAt: new Date(externalPayment.paidAt),
    renewSubscription: isRenewal,
    cancelCharge: () => deps.cancelAsaasPayment(paymentId, account),
    now: deps.now?.() ?? new Date(),
  })
  if (registered.cancelError) return new Output(false, [], [registered.cancelError], null)
  if (!registered.created) return new Output(false, [], [ALREADY_PAID], null)

  await deps.notifySale(
    buildChargeSale({
      buyerEmail: input.masterEmail,
      paidAt: externalPayment.paidAt,
      saleId: paymentId,
      paymentId,
      amount,
      description: payment.description ?? null,
      isRenewal,
    })
  )
  return new Output(true, ["Cobrança marcada como paga externamente"], [], {
    asaasPaymentId: paymentId,
    renewedUntil: registered.renewedUntil?.toISOString() ?? null,
    externalPayment,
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
