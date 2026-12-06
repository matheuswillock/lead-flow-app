import { paymentProviderConfigRepository } from "@/app/api/infra/data/repositories/paymentProviderConfig/PaymentProviderConfigRepository"
import {
  createPaymentProviderRouter,
  resolvePaymentProviderEnvironment,
} from "@/app/api/useCases/paymentProviderPayment/paymentProviderPaymentComposition"
import { getProviderBranding, type CheckoutPaymentProvider } from "@/components/public-checkout/providerBranding"

export type ResolvedCheckoutProviderBranding = {
  provider: string
  label: string
  logoUrl: string | null
  logoAlt: string | null
}

/**
 * Resolve o provider responsável pelo checkout a partir do roteador vigente e da identidade
 * configurada no backoffice (`displayName`, `logoUrl`, `logoAltText`), com fallback estático.
 */
export async function resolveCheckoutProviderBranding(): Promise<ResolvedCheckoutProviderBranding | null> {
  try {
    const environment = resolvePaymentProviderEnvironment()
    const router = await createPaymentProviderRouter(environment)
    const selected = await router.select({
      environment,
      requiredCapabilities: ["ONE_TIME_PAYMENT", "PIX"],
    })
    const stored = await paymentProviderConfigRepository.readBranding(
      selected.provider,
      environment,
      selected.externalAccountContext,
    )
    const fallback = getProviderBranding(selected.provider as CheckoutPaymentProvider)
    return {
      provider: selected.provider,
      label: stored?.displayName ?? fallback?.label ?? selected.provider,
      logoUrl: stored?.logoUrl ?? fallback?.logoUrl ?? null,
      logoAlt: stored?.logoAltText ?? fallback?.logoAlt ?? stored?.displayName ?? fallback?.label ?? selected.provider,
    }
  } catch {
    return null
  }
}
