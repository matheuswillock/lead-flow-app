import type { AsaasAccountId } from "@/lib/asaas"
import { resolveAsaasAccount } from "@/lib/asaas/asaas-account"
import type { RecurringBillingCapability } from "@/lib/payment-provider/contracts"
import { AsaasMigrationGateway } from "@/app/api/infra/gateways/asaasMigration/AsaasMigrationGateway"
import { AsaasPaymentProvider } from "./AsaasPaymentProvider"

/**
 * Registro das recorrências criadas antes do checkout interno: hoje só existem no provedor
 * antigo, nas contas `primary` e `legacy`. Único ponto fora do adapter que sabe qual provedor é
 * dono delas (decisão 28); o resto do sistema guarda e repassa a chave e o contexto da conta.
 */
export const LEGACY_RECURRENCE_PROVIDER = "ASAAS"

const ACCOUNTS: readonly AsaasAccountId[] = ["primary", "legacy"]

export function resolveLegacyRecurrenceBilling(externalAccountContext: string): RecurringBillingCapability {
  const account = ACCOUNTS.find((candidate) => candidate === externalAccountContext)
  if (!account) throw new Error(`Contexto de conta da recorrência antiga inválido: ${externalAccountContext}`)
  const resolved = resolveAsaasAccount(account)
  return new AsaasPaymentProvider(new AsaasMigrationGateway(), {
    config: {
      baseUrl: resolved.baseUrl,
      account,
      environment: resolved.environment === "production" ? "PRODUCTION" : "DEV",
    },
  })
}
