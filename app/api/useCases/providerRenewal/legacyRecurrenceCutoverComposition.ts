import { randomUUID } from "node:crypto"
import { LegacyRecurrenceCutoverRepository } from "@/app/api/infra/data/repositories/legacyRecurrence/LegacyRecurrenceCutoverRepository"
import {
  LEGACY_RECURRENCE_PROVIDER,
  resolveLegacyRecurrenceBilling,
} from "@/app/api/infra/providers/legacyRecurrenceRegistry"
import { BILLING_GRACE_DAYS } from "@/app/api/shared/billing/billingGraceWindow"
import { overdueReminderUseCase } from "@/app/api/useCases/billing/OverdueReminderUseCase"
import {
  createPaymentProviderRouter,
  resolvePaymentProviderEnvironment,
} from "@/app/api/useCases/paymentProviderPayment/paymentProviderPaymentComposition"
import { invalidateAccountAccessStatusCache } from "@/lib/cache/invalidation"
import { isProviderRenewalEnabled } from "@/lib/payment-provider/renewal-kill-switch"
import { LegacyRecurrenceCutoverUseCase } from "./LegacyRecurrenceCutoverUseCase"

export const legacyRecurrenceCutoverRepository = new LegacyRecurrenceCutoverRepository(
  LEGACY_RECURRENCE_PROVIDER,
  (profileId) => invalidateAccountAccessStatusCache({ accountMasterId: profileId }),
)

/** Repasse real da carteira antiga no vencimento, atrás de PAYMENT_PROVIDER_RENEWAL_ENABLED. */
export function createLegacyRecurrenceCutoverUseCase(): LegacyRecurrenceCutoverUseCase {
  return new LegacyRecurrenceCutoverUseCase({
    isEnabled: () => isProviderRenewalEnabled(),
    store: legacyRecurrenceCutoverRepository,
    billingFor: (candidate) => resolveLegacyRecurrenceBilling(candidate.externalAccountContext),
    selectActiveProvider: async () => {
      const environment = resolvePaymentProviderEnvironment()
      const router = await createPaymentProviderRouter(environment)
      const selected = await router.select({ environment, requiredCapabilities: ["ONE_TIME_PAYMENT", "PIX"] })
      return selected.provider
    },
    notifyMaster: (profileId) => overdueReminderUseCase.notifyGraceForProfile(profileId),
    graceDays: BILLING_GRACE_DAYS,
    newLeaseOwner: () => `legacy-recurrence-cutover:${randomUUID()}`,
  })
}
