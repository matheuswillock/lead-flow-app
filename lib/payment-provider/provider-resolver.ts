import type { ChargeCancellationCapability, ChargeHistoryCapability, OneTimePaymentCapability } from "./contracts"
import type { PaymentProviderEnvironment, PaymentProviderKey } from "./types"

export type ProviderSelection = {
  readonly provider: PaymentProviderKey
  readonly environment: PaymentProviderEnvironment
  readonly externalAccountContext: string
}

export type ProviderFactory = (
  environment: PaymentProviderEnvironment,
  externalAccountContext: string,
) => Promise<OneTimePaymentCapability>

/**
 * Único lugar que liga a chave do provedor (escolhida pelo roteador a partir da configuração) à sua
 * implementação. Trocar ou somar um provedor é registrar uma fábrica aqui; ninguém mais referencia
 * um provedor concreto.
 */
export function createProviderResolver(factories: Partial<Record<PaymentProviderKey, ProviderFactory>>) {
  return async (selection: ProviderSelection): Promise<OneTimePaymentCapability> => {
    const factory = factories[selection.provider]
    if (!factory) throw new Error(`Provedor de pagamento não suportado: ${selection.provider}`)
    return factory(selection.environment, selection.externalAccountContext)
  }
}

export type ChargeCancellationFactory = (externalAccountContext: string) => ChargeCancellationCapability

/** Liga a chave gravada numa cobrança ao adapter que sabe encerrá-la. */
export function createChargeCancellationResolver(
  factories: Partial<Record<PaymentProviderKey, ChargeCancellationFactory>>,
) {
  return (selection: {
    readonly provider: PaymentProviderKey
    readonly externalAccountContext: string
  }): ChargeCancellationCapability => {
    const factory = factories[selection.provider]
    if (!factory) throw new Error(`Provedor sem cancelamento de cobrança: ${selection.provider}`)
    return factory(selection.externalAccountContext)
  }
}

export type ChargeHistorySelection = {
  readonly provider: PaymentProviderKey
  readonly externalAccountContext: string
}

export type ChargeHistoryFactory = (externalAccountContext: string) => ChargeHistoryCapability

/** Liga a chave do provedor ao adapter que consulta as cobranças de um cliente. */
export function createChargeHistoryResolver(
  factories: Partial<Record<PaymentProviderKey, ChargeHistoryFactory>>,
) {
  return (selection: ChargeHistorySelection): ChargeHistoryCapability => {
    const factory = factories[selection.provider]
    if (!factory) throw new Error(`Provedor sem histórico de cobranças: ${selection.provider}`)
    return factory(selection.externalAccountContext)
  }
}
