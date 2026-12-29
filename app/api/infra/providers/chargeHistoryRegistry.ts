import type { ChargeHistorySelection } from "@/lib/payment-provider/provider-resolver"
import { createChargeHistoryResolver } from "@/lib/payment-provider/provider-resolver"
import { PAYMENT_PROVIDER_KEYS } from "@/lib/payment-provider/types"
import { AsaasMigrationGateway } from "@/app/api/infra/gateways/asaasMigration/AsaasMigrationGateway"
import { createAsaasPaymentProviderForAccount } from "./AsaasPaymentProvider"

/** Cadastro do cliente num provedor cujas cobranças precisam ser consultadas lá. */
export type RemoteCustomerAccount = ChargeHistorySelection & { readonly customerId: string }

type LegacyCustomerColumns = {
  readonly asaasCustomerId: string | null
  readonly asaasCustomerAccount: string
}

type LegacyAdhesionColumns = {
  readonly asaasCustomerId: string | null
  readonly asaasAccount: string
}

/**
 * Registro dos provedores com histórico remoto. Provedor novo cujas cobranças já ficam no nosso
 * banco não entra aqui; um que precise de consulta remota entra com a fábrica dele.
 */
export const resolveChargeHistory = createChargeHistoryResolver({
  [PAYMENT_PROVIDER_KEYS.ASAAS]: (accountContext) =>
    createAsaasPaymentProviderForAccount(new AsaasMigrationGateway(), accountContext),
})

/**
 * Traduz as colunas legadas (conta atual do perfil e conta de cada adesão, preservada na migração)
 * em cadastros neutros, sem repetir. A conta atual do perfil vem primeiro.
 */
export function listRemoteCustomerAccounts(
  profile: LegacyCustomerColumns,
  adhesions: readonly LegacyAdhesionColumns[],
): RemoteCustomerAccount[] {
  const candidates = [
    { externalAccountContext: profile.asaasCustomerAccount, customerId: profile.asaasCustomerId },
    ...adhesions.map((adhesion) => ({
      externalAccountContext: adhesion.asaasAccount,
      customerId: adhesion.asaasCustomerId,
    })),
  ]
  const accounts = new Map<string, RemoteCustomerAccount>()
  for (const { externalAccountContext, customerId } of candidates) {
    if (!customerId) continue
    const key = `${externalAccountContext}:${customerId}`
    if (!accounts.has(key)) {
      accounts.set(key, { provider: PAYMENT_PROVIDER_KEYS.ASAAS, externalAccountContext, customerId })
    }
  }
  return [...accounts.values()]
}
