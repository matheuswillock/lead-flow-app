import { describe, expect, it } from "bun:test";
import type { RecurringCharge } from "@/lib/payment-provider/contracts";
import { LegacyAsaasRenewalCutover, type LegacyAsaasRenewalCutoverDeps } from "./LegacyAsaasRenewalCutover";
import type { LegacyRecurrenceCandidate } from "./LegacyRecurrenceCutoverUseCase";

const candidate: LegacyRecurrenceCandidate = {
  profileId: "profile-1",
  recurrenceId: "sub_1",
  externalAccountContext: "primary",
  observedFrom: "2027-01-01",
  stoppedAt: null,
  routedCycleKey: null,
  notifiedAt: null,
};

function build(
  overrides: Partial<LegacyAsaasRenewalCutoverDeps> = {},
  charges: RecurringCharge[] = [
    { externalId: "pay_dez", dueDate: "2026-12-09", status: "OPEN" },
    { externalId: "pay_jan", dueDate: "2027-01-09", status: "OPEN" },
    { externalId: "pay_nov", dueDate: "2026-11-09", status: "PAID" },
  ],
) {
  const calls: string[] = [];
  const deps: LegacyAsaasRenewalCutoverDeps = {
    isEnabled: () => true,
    findCandidate: async () => candidate,
    acquireLease: async () => {
      calls.push("lease");
      return true;
    },
    releaseLease: async () => {
      calls.push("release");
    },
    markStopped: async () => {
      calls.push("marked-stopped");
    },
    billingFor: () => ({
      getRecurrence: async () => null,
      listRecurrenceCharges: async () => charges.map((charge) => ({ ...charge })),
      stopRecurrence: async (id) => {
        calls.push(`stop:${id}`);
      },
      cancelCharge: async (id) => {
        calls.push(`cancel:${id}`);
        const index = charges.findIndex((charge) => charge.externalId === id);
        charges[index] = { ...charges[index], status: "CLOSED" };
        return true;
      },
    }),
    markOnRouter: async (profileId, provider) => {
      calls.push(`mark:${profileId}:${provider}`);
    },
    markSettledByRouter: async (profileId, provider) => {
      calls.push(`settled:${profileId}:${provider}`);
    },
    newLeaseOwner: () => "owner",
    ...overrides,
  };
  return { cutover: new LegacyAsaasRenewalCutover(deps), calls };
}

describe("LegacyAsaasRenewalCutover (renovação paga pelo provedor ativo)", () => {
  it("para a emissão, cancela as cobranças em aberto e só então marca a conta com o provedor que recebeu", async () => {
    const { cutover, calls } = build();

    await cutover.cutOver("profile-1", "ROUTED_KEY");

    expect(calls).toEqual([
      "lease",
      "marked-stopped",
      "stop:sub_1",
      "cancel:pay_dez",
      "cancel:pay_jan",
      "mark:profile-1:ROUTED_KEY",
      "settled:profile-1:ROUTED_KEY",
      "release",
    ]);
  });

  it("cobrança que segue em aberto no antigo impede a marcação (a reentrega do evento repete o corte)", async () => {
    const { cutover, calls } = build({
      billingFor: () => ({
        getRecurrence: async () => null,
        listRecurrenceCharges: async () => [{ externalId: "pay_jan", dueDate: "2027-01-09", status: "OPEN" }],
        stopRecurrence: async () => {},
        cancelCharge: async () => true,
      }),
    });

    await expect(cutover.cutOver("profile-1", "ROUTED_KEY")).rejects.toThrow("pay_jan");
    expect(calls).not.toContain("mark:profile-1:ROUTED_KEY");
    expect(calls.at(-1)).toBe("release");
  });

  it("já repassada ou sem recorrência antiga: não faz nada", async () => {
    const { cutover, calls } = build({ findCandidate: async () => null });

    await cutover.cutOver("profile-1", "ROUTED_KEY");

    expect(calls).toEqual([]);
  });

  it("kill switch desligado: não consulta, não para e não marca", async () => {
    const { cutover, calls } = build({
      isEnabled: () => false,
      findCandidate: async () => {
        calls.push("find");
        return candidate;
      },
    });

    await cutover.cutOver("profile-1", "ROUTED_KEY");

    expect(calls).toHaveLength(0);
  });

  it("outra execução com o lease: falha para a reentrega repetir", async () => {
    const { cutover, calls } = build({ acquireLease: async () => false });

    await expect(cutover.cutOver("profile-1", "ROUTED_KEY")).rejects.toThrow();
    expect(calls).toEqual([]);
  });
});
