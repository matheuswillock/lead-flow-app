import type { PurchaseConfirmedEventInput } from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"

/** Valor em reais (número ou texto) para centavos; `null` quando ausente ou inválido. */
export function toAmountCents(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const amount = Number(value)
  return Number.isFinite(amount) ? Math.round(amount * 100) : null
}

type SaleBase = {
  buyerEmail: string
  /** Quando a baixa foi gravada; vira `confirmedAt` da notificação. */
  paidAt: string
}

function base(input: SaleBase) {
  return {
    buyerName: "Cliente Corretor Studio",
    buyerEmail: input.buyerEmail,
    paymentMethod: "EXTERNAL",
    provider: "EXTERNAL" as const,
    confirmedAt: new Date(input.paidAt),
  }
}

/** Ação pendente (add-on, upgrade) baixada externamente; mesma venda que o webhook notifica. */
export function buildPendingActionSale(
  input: SaleBase & { pendingActionId: string; asaasPaymentId: string | null; payload: unknown }
): PurchaseConfirmedEventInput {
  const payload =
    input.payload && typeof input.payload === "object" && !Array.isArray(input.payload)
      ? (input.payload as Record<string, unknown>)
      : {}
  const reference = `pending-action-${input.pendingActionId}`
  return {
    ...base(input),
    saleOrigin: "pending_action",
    saleId: reference,
    paymentId: input.asaasPaymentId ?? reference,
    planName: "Ação pendente / Upgrade",
    amountCents: toAmountCents(payload.totalCharge),
  }
}

/** Compra de plataforma (add-on) baixada externamente; `details` é o resultado de `applyPaidPurchase`. */
export function buildPlatformPurchaseSale(
  input: SaleBase & { asaasPaymentId: string; purchaseId: string; details: unknown }
): PurchaseConfirmedEventInput {
  const details = (input.details && typeof input.details === "object" ? input.details : {}) as {
    purchaseType?: string
    checkoutId?: string
    productSlug?: string
    amount?: number
    description?: string | null
  }
  return {
    ...base(input),
    saleOrigin: "platform_purchase",
    saleId: details.checkoutId ?? input.purchaseId,
    paymentId: input.asaasPaymentId,
    planName: details.description || details.productSlug || details.purchaseType || "Add-on",
    amountCents: typeof details.amount === "number" ? Math.round(details.amount * 100) : null,
  }
}

/** Ordem de alteração de assinatura baixada externamente; `result` é o retorno de `applyPaidChangeOrder`. */
export function buildChangeOrderSale(
  input: SaleBase & { asaasPaymentId: string; orderId: string; result: unknown }
): PurchaseConfirmedEventInput {
  const result = (input.result && typeof input.result === "object" ? input.result : {}) as {
    chargeAmount?: unknown
    targetAmount?: unknown
    amount?: unknown
  }
  return {
    ...base(input),
    saleOrigin: "subscription_change_order",
    saleId: input.orderId,
    paymentId: input.asaasPaymentId,
    planName: "Alteração de assinatura",
    // `applyPaidChangeOrder` devolve a ordem com `chargeAmount`; os outros nomes ficam de reserva.
    amountCents: toAmountCents(result.chargeAmount ?? result.targetAmount ?? result.amount),
  }
}

/** Cobrança avulsa (backoffice ou Asaas sem registro) ou renovação recorrente baixada externamente. */
export function buildChargeSale(
  input: SaleBase & {
    saleId: string
    paymentId: string
    amount: number
    description: string | null
    isRenewal: boolean
  }
): PurchaseConfirmedEventInput {
  return {
    ...base(input),
    saleOrigin: input.isRenewal ? "subscription_renewal" : "standalone_charge",
    saleId: input.saleId,
    paymentId: input.paymentId,
    planName: input.description?.trim() || (input.isRenewal ? "Renovação de assinatura" : "Cobrança avulsa"),
    amountCents: toAmountCents(input.amount),
  }
}
