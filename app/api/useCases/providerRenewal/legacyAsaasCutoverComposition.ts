import { randomUUID } from "node:crypto";
import { providerRenewalRepository } from "@/app/api/infra/data/repositories/providerRenewal/ProviderRenewalRepository";
import { resolveLegacyRecurrenceBilling } from "@/app/api/infra/providers/legacyRecurrenceRegistry";
import { isProviderRenewalEnabled } from "@/lib/payment-provider/renewal-kill-switch";
import { LegacyAsaasRenewalCutover } from "./LegacyAsaasRenewalCutover";
import { legacyRecurrenceCutoverRepository } from "./legacyRecurrenceCutoverComposition";

/** Corte legado real na regularização: o provedor antigo só é acessado pelo adapter (decisão 28). */
export function createLegacyAsaasRenewalCutover(): LegacyAsaasRenewalCutover {
  return new LegacyAsaasRenewalCutover({
    isEnabled: () => isProviderRenewalEnabled(),
    findCandidate: (profileId) => legacyRecurrenceCutoverRepository.findCandidate(profileId),
    acquireLease: (candidate, owner, until) => legacyRecurrenceCutoverRepository.acquireLease(candidate, owner, until),
    releaseLease: (profileId, owner, outcome) => legacyRecurrenceCutoverRepository.releaseLease(profileId, owner, outcome),
    markStopped: (profileId) => legacyRecurrenceCutoverRepository.markStopped(profileId),
    billingFor: (candidate) => resolveLegacyRecurrenceBilling(candidate.externalAccountContext),
    markOnRouter: (profileId, provider) => providerRenewalRepository.markOnRouter(profileId, provider),
    markSettledByRouter: (profileId, provider) => legacyRecurrenceCutoverRepository.markSettledByRouter(profileId, provider),
    newLeaseOwner: () => `legacy-recurrence-settlement:${randomUUID()}`,
  });
}
