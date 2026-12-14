import type { AsaasAccount, SubscriptionStatus } from "@prisma/client";
import { prisma } from "@/app/api/infra/data/prisma";

export interface AsaasSubscriptionSyncSnapshot {
  asaasSubscriptionId: string | null;
  hasPermanentSubscription: boolean;
  // DA2 (20 — Assinaturas — Backend E4). Resolvida a partir do Profile
  // (fonte confiável de qual conta o sync acabou de consultar) e gravada
  // de volta no ProfileSubscription por `saveSyncData` — achado P1 da
  // revisão do PR #1207 (thread PRRT_...CUk4): antes desta correção, o
  // `asaasSubscriptionId` era gravado sem a conta e o upsert caía no
  // `@default(primary)` do schema mesmo quando o pointer é legacy.
  asaasSubscriptionAccount: AsaasAccount;
  /**
   * A conta já é cobrada por um provedor do roteador (`ProfileSubscription.provider` preenchido). O
   * id da assinatura do Asaas fica só como trilha de auditoria, e o Asaas devolveria a assinatura
   * cancelada como inativa: o sync não pode gravar esse estado por cima do que o pagamento restaurou.
   */
  isRoutedByProvider: boolean;
  /**
   * A emissão da recorrência foi parada pelo repasse no vencimento (decisão 27). A consulta
   * devolveria "inativa", que viraria `canceled` antes de o ciclo passar ao provedor ativo.
   */
  isRecurrenceHandedOver: boolean;
}

export interface AsaasSubscriptionSyncData {
  subscriptionStatus?: SubscriptionStatus;
  subscriptionCycle?: string;
  subscriptionNextDueDate?: Date;
  subscriptionStartDate?: Date;
  subscriptionEndDate?: Date;
  subscriptionLastSyncedAt: Date;
}

class PrismaAsaasSubscriptionSyncRepository {
  async getSyncSnapshot(profileId: string): Promise<AsaasSubscriptionSyncSnapshot | null> {
    const [profileSubscription, profile, handover] = await Promise.all([
      prisma.profileSubscription.findUnique({
        where: { profileId },
        select: {
          asaasSubscriptionId: true,
          // Achado P1 da revisão do PR #1207 (thread PRRT_...ZZPb): a conta
          // TEM de vir da mesma linha que ganhou o id — ver abaixo.
          asaasSubscriptionAccount: true,
          hasPermanentSubscription: true,
          provider: true,
        },
      }),
      prisma.profile.findUnique({
        where: { id: profileId },
        select: {
          asaasSubscriptionId: true,
          hasPermanentSubscription: true,
          asaasSubscriptionAccount: true,
        },
      }),
      prisma.legacyRecurrenceCutover.findFirst({
        where: { profileId, stoppedAt: { not: null } },
        select: { id: true },
      }),
    ]);

    if (!profile && !profileSubscription) return null;

    // Achado P1 da revisão do PR #1207 (chatgpt-codex-connector, thread
    // PRRT_...ZZPb): o par (id, conta) tem de sair da MESMA linha. A versão
    // anterior pegava o id do ProfileSubscription (quando existia) e a conta
    // sempre do Profile — no caso divergente que a correção do achado CUk2
    // preserva de propósito (ProfileSubscription de produto/conta distinta
    // do ponteiro do Profile), isso roteava o GET para a conta errada e
    // 404ava em série, além de `saveSyncData` regravar essa conta alheia de
    // volta na linha da assinatura.
    const subscriptionPointerWins = Boolean(profileSubscription?.asaasSubscriptionId);

    return {
      asaasSubscriptionId: profileSubscription?.asaasSubscriptionId ?? profile?.asaasSubscriptionId ?? null,
      hasPermanentSubscription:
        profileSubscription?.hasPermanentSubscription === true || profile?.hasPermanentSubscription === true,
      asaasSubscriptionAccount: subscriptionPointerWins
        ? (profileSubscription?.asaasSubscriptionAccount ?? "primary")
        : (profile?.asaasSubscriptionAccount ?? "primary"),
      isRoutedByProvider: Boolean(profileSubscription?.provider),
      isRecurrenceHandedOver: Boolean(handover),
    };
  }

  async saveSyncData(
    profileId: string,
    asaasSubscriptionId: string,
    asaasSubscriptionAccount: AsaasAccount,
    data: AsaasSubscriptionSyncData
  ): Promise<void> {
    await prisma.profileSubscription.upsert({
      where: { profileId },
      create: {
        profileId,
        asaasSubscriptionId,
        asaasSubscriptionAccount,
        ...data,
      },
      // Regrava a conta a cada sync — auto-corretivo: já sabemos a conta
      // certa (é a que acabou de responder a este GET) e não custa nada
      // reforçá-la, inclusive em cima de uma linha mal rotulada por um
      // backfill antigo.
      update: { asaasSubscriptionAccount, ...data },
    });

    await prisma.profile.update({
      where: { id: profileId },
      data: {
        subscriptionStatus: data.subscriptionStatus,
        subscriptionCycle: data.subscriptionCycle,
        subscriptionNextDueDate: data.subscriptionNextDueDate,
        subscriptionStartDate: data.subscriptionStartDate,
        subscriptionEndDate: data.subscriptionEndDate,
      },
    });
  }
}

export const asaasSubscriptionSyncRepository = new PrismaAsaasSubscriptionSyncRepository();
