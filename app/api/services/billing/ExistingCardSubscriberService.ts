import type { NextResponse } from "next/server"
import { resolveLegacyRecurrenceBilling } from "@/app/api/infra/providers/legacyRecurrenceRegistry"
import {
  assertCardChoiceAllowedForAccount,
  resolveBillingTypesForAccount,
  type CardSubscriberCandidate,
  type FetchSubscriptionCardInfo,
} from "@/lib/payment-methods/existing-card-subscriber"
import { resolveCardAvailability, type AvailableBillingTypes } from "@/lib/payment-methods/availability"
import { toPaymentMethodUnavailableResponse } from "@/lib/payment-methods/route-guard"

/**
 * Lê a recorrência antiga (conta persistida no perfil) pelo adapter para saber se há cartão
 * guardado. É a mesma fonte que IncrementalBillingService usa para reaproveitar o token.
 */
export const fetchAsaasSubscriptionCardInfo: FetchSubscriptionCardInfo = async ({
  asaasSubscriptionId,
  asaasSubscriptionAccount,
}) => {
  const recurrence = await resolveLegacyRecurrenceBilling(asaasSubscriptionAccount).getRecurrence(asaasSubscriptionId)
  // Recorrência parada (repasse no vencimento) não cobra mais o cartão: não conta como assinante com cartão.
  const chargesCard = recurrence?.paymentMethod === "CARD" && recurrence.status !== "ended"
  return {
    billingType: chargesCard ? "CREDIT_CARD" : undefined,
    creditCardToken: chargesCard ? recurrence.storedCardToken : null,
  }
}

/** Lança PaymentMethodUnavailableError quando o cartão é uma NOVA escolha e está desligado. */
export function assertCardChoiceAllowedForMaster(
  billingType: unknown,
  master: CardSubscriberCandidate | null | undefined,
  fetchCardInfo: FetchSubscriptionCardInfo = fetchAsaasSubscriptionCardInfo,
): Promise<void> {
  return assertCardChoiceAllowedForAccount(
    typeof billingType === "string" ? billingType : null,
    master,
    fetchCardInfo,
  )
}

/** Versão para rotas: devolve a resposta 422 pronta, ou null quando o método é permitido. */
export async function rejectUnavailableBillingTypeForMaster(
  billingType: unknown,
  master: CardSubscriberCandidate | null | undefined,
): Promise<NextResponse | null> {
  try {
    await assertCardChoiceAllowedForMaster(billingType, master)
    return null
  } catch (error) {
    const response = toPaymentMethodUnavailableResponse(error)
    if (response) return response
    throw error
  }
}

/** Tipos de cobrança que esta conta pode escolher (inclui cartão para assinante com cartão). */
export async function resolveAvailableBillingTypesForMaster(
  master: CardSubscriberCandidate | null | undefined,
  fetchCardInfo: FetchSubscriptionCardInfo = fetchAsaasSubscriptionCardInfo,
): Promise<AvailableBillingTypes> {
  const { availableBillingTypes } = await resolveCardAvailability()
  return resolveBillingTypesForAccount(master, fetchCardInfo, availableBillingTypes)
}
