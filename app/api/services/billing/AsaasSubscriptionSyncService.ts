import {
  asaasSubscriptionSyncRepository,
  type AsaasSubscriptionSyncData,
  type AsaasSubscriptionSyncSnapshot,
} from "@/app/api/infra/data/repositories/billing/AsaasSubscriptionSyncRepository";
import { resolveLegacyRecurrenceBilling } from "@/app/api/infra/providers/legacyRecurrenceRegistry";
import type { RecurrenceSnapshot, RecurringBillingCapability } from "@/lib/payment-provider/contracts";
import type { AsaasAccount, SubscriptionStatus } from "@prisma/client";

export type AsaasSubscriptionSyncDeps = {
  readonly snapshots: {
    getSyncSnapshot(profileId: string): Promise<AsaasSubscriptionSyncSnapshot | null>;
    saveSyncData(
      profileId: string,
      asaasSubscriptionId: string,
      asaasSubscriptionAccount: AsaasAccount,
      data: AsaasSubscriptionSyncData,
    ): Promise<void>;
  };
  /** Adapter da recorrência antiga pela conta do ponteiro (decisão 28: só pelo adapter). */
  readonly billingFor: (externalAccountContext: string) => Pick<RecurringBillingCapability, "getRecurrence">;
};

function toLocalStatus(status: RecurrenceSnapshot["status"]): SubscriptionStatus | undefined {
  if (status === "active") return "active";
  if (status === "past_due") return "past_due";
  if (status === "ended") return "canceled";
  return undefined;
}

const toDate = (value: string | null) => (value ? new Date(value) : undefined);

export class AsaasSubscriptionSyncService {
  constructor(
    private readonly deps: AsaasSubscriptionSyncDeps = {
      snapshots: asaasSubscriptionSyncRepository,
      billingFor: resolveLegacyRecurrenceBilling,
    },
  ) {}

  async syncFromAsaas(profileId: string): Promise<Date | null> {
    const syncSnapshot = await this.deps.snapshots.getSyncSnapshot(profileId);
    if (!syncSnapshot || syncSnapshot.hasPermanentSubscription) {
      return null;
    }

    // Conta já passada para o roteador, ou com a emissão parada pelo repasse no vencimento: o
    // provedor antigo devolveria a assinatura como inativa, que viraria `canceled` por cima do
    // estado que o produto controla agora.
    if (syncSnapshot.isRoutedByProvider || syncSnapshot.isRecurrenceHandedOver) {
      return null;
    }

    if (!syncSnapshot.asaasSubscriptionId) {
      return null;
    }

    // DA2 (20 — Assinaturas — Backend E4): roteia pela conta do ponteiro —
    // sub_ legado bate 404 na primary durante a janela dual.
    const recurrence = await this.deps
      .billingFor(syncSnapshot.asaasSubscriptionAccount)
      .getRecurrence(syncSnapshot.asaasSubscriptionId);
    if (!recurrence) return null;

    const syncedAt = new Date();
    await this.deps.snapshots.saveSyncData(
      profileId,
      syncSnapshot.asaasSubscriptionId,
      syncSnapshot.asaasSubscriptionAccount,
      {
        subscriptionStatus: toLocalStatus(recurrence.status),
        subscriptionCycle: recurrence.cycle ?? undefined,
        subscriptionNextDueDate: toDate(recurrence.nextDueDate),
        subscriptionStartDate: toDate(recurrence.startedAt),
        subscriptionEndDate: toDate(recurrence.endsAt),
        subscriptionLastSyncedAt: syncedAt,
      },
    );

    return syncedAt;
  }
}

export const asaasSubscriptionSyncService = new AsaasSubscriptionSyncService();
