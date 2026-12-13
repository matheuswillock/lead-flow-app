import type { RecurringBillingCapability } from "@/lib/payment-provider/contracts";
import type { LegacyRecurrenceCandidate, LegacyRecurrenceCutoverStore } from "./LegacyRecurrenceCutoverUseCase";

const LEASE_MS = 2 * 60 * 1000;

export type LegacyAsaasRenewalCutoverDeps = Pick<
  LegacyRecurrenceCutoverStore,
  "acquireLease" | "releaseLease" | "markStopped"
> & {
  /** Kill switch: desligado, o corte não toca o provedor antigo nem a conta. */
  readonly isEnabled: () => boolean;
  /** Recorrência antiga ainda não repassada da conta, ou `null`. */
  readonly findCandidate: (profileId: string) => Promise<LegacyRecurrenceCandidate | null>;
  readonly billingFor: (candidate: LegacyRecurrenceCandidate) => RecurringBillingCapability;
  readonly markOnRouter: (profileId: string, provider: string) => Promise<void>;
  /** Grava o repasse como concluído pela regularização, para o cron do vencimento não repetir. */
  readonly markSettledByRouter: (profileId: string, provider: string) => Promise<void>;
  readonly newLeaseOwner: () => string;
};

/**
 * Corte na regularização: a renovação de uma conta que ainda tem recorrência no provedor antigo
 * foi paga pelo provedor ativo. Para a emissão no antigo, cancela o que estiver em aberto lá
 * (conferindo de novo) e só então marca a conta com o provedor que recebeu. A ordem deixa o corte
 * retomável: se algo falhar, a reentrega do evento refaz os passos que faltam.
 */
export class LegacyAsaasRenewalCutover {
  constructor(private readonly deps: LegacyAsaasRenewalCutoverDeps) {}

  async cutOver(profileId: string, provider: string): Promise<void> {
    if (!this.deps.isEnabled()) return;
    const candidate = await this.deps.findCandidate(profileId);
    if (!candidate) return;

    const owner = this.deps.newLeaseOwner();
    if (!(await this.deps.acquireLease(candidate, owner, new Date(Date.now() + LEASE_MS)))) {
      throw new Error("Repasse da recorrência antiga em andamento por outra execução");
    }

    let error: string | null = null;
    try {
      const billing = this.deps.billingFor(candidate);
      // A marca liga a guarda do webhook; a chamada (idempotente) é refeita sempre, porque a marca
      // não confirma que o provedor antigo parou.
      if (!candidate.stoppedAt) await this.deps.markStopped(profileId);
      await billing.stopRecurrence(candidate.recurrenceId);
      await this.cancelOpenCharges(billing, candidate);
      await this.deps.markOnRouter(profileId, provider);
      await this.deps.markSettledByRouter(profileId, provider);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
      throw cause;
    } finally {
      await this.deps.releaseLease(profileId, owner, { error });
    }
  }

  private async cancelOpenCharges(billing: RecurringBillingCapability, candidate: LegacyRecurrenceCandidate) {
    const open = (await billing.listRecurrenceCharges(candidate.recurrenceId)).filter((charge) => charge.status === "OPEN");
    for (const charge of open) await billing.cancelCharge(charge.externalId);
    if (open.length === 0) return;

    const after = new Map(
      (await billing.listRecurrenceCharges(candidate.recurrenceId)).map((charge) => [charge.externalId, charge.status]),
    );
    const stillOpen = open.filter((charge) => after.get(charge.externalId) === "OPEN").map((charge) => charge.externalId);
    if (stillOpen.length > 0) throw new Error(`Cobranças ainda em aberto no provedor antigo: ${stillOpen.join(", ")}`);

    const paidMeanwhile = open.filter((charge) => after.get(charge.externalId) === "PAID").map((charge) => charge.externalId);
    if (paidMeanwhile.length > 0) {
      // O ciclo foi pago nos dois provedores: segue o corte (o ativo já recebeu) e pede devolução manual.
      console.error("[LegacyAsaasRenewalCutover] pagamento em dobro: devolver no provedor antigo", {
        profileId: candidate.profileId,
        charges: paidMeanwhile,
      });
    }
  }
}
