import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { PROVIDER_RENEWAL_ENABLED_ENV } from "@/lib/payment-provider/renewal-kill-switch";

const stopRecurrence = mock(async () => {});
const markSettledByRouter = mock(async () => {});

mock.module("./legacyRecurrenceCutoverStore", () => ({
  legacyRecurrenceCutoverRepository: {
    findCandidate: async (profileId: string) => ({
      profileId,
      recurrenceId: "sub_1",
      externalAccountContext: "primary",
      observedFrom: "2027-01-01",
      stoppedAt: null,
      routedCycleKey: null,
      notifiedAt: null,
    }),
    acquireLease: async () => true,
    releaseLease: async () => {},
    markStopped: async () => {},
    markSettledByRouter,
  },
}));
mock.module("@/app/api/infra/providers/legacyRecurrenceRegistry", () => ({
  resolveLegacyRecurrenceBilling: () => ({ stopRecurrence, listRecurrenceCharges: async () => [] }),
}));
mock.module("@/app/api/infra/data/repositories/providerRenewal/ProviderRenewalRepository", () => ({
  providerRenewalRepository: { markOnRouter: async () => {} },
}));

const { createLegacyAsaasRenewalCutover } = await import("./legacyAsaasCutoverComposition");

describe("corte da recorrência antiga no pagamento", () => {
  const originalValue = process.env[PROVIDER_RENEWAL_ENABLED_ENV];

  beforeEach(() => {
    delete process.env[PROVIDER_RENEWAL_ENABLED_ENV];
  });

  afterAll(() => {
    if (originalValue === undefined) delete process.env[PROVIDER_RENEWAL_ENABLED_ENV];
    else process.env[PROVIDER_RENEWAL_ENABLED_ENV] = originalValue;
  });

  it("todo pagamento migra a conta, mesmo com o repasse no vencimento desligado", async () => {
    await createLegacyAsaasRenewalCutover().cutOver("profile-1", "OUTRO_PSP");

    expect(stopRecurrence).toHaveBeenCalledWith("sub_1");
    expect(markSettledByRouter).toHaveBeenCalledWith("profile-1", "OUTRO_PSP");
  });
});
