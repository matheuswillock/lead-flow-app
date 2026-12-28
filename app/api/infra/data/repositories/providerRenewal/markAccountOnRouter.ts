import type { Prisma } from "@prisma/client";

/**
 * Marca a conta como do roteador. Idempotente: só atua sobre linha ainda sem provedor.
 * Conta cujo id do provedor antigo está só no perfil não tem linha de assinatura; sem ela o sync
 * antigo continuaria consultando a assinatura cancelada. Então a linha nasce espelhando o perfil
 * (status, vencimento, prazo e o ponteiro antigo, que fica como auditoria), para a decisão de
 * acesso seguir lendo os mesmos valores.
 */
export async function markAccountOnRouter(
  transaction: Prisma.TransactionClient,
  profileId: string,
  provider: string,
): Promise<void> {
  const existing = await transaction.profileSubscription.findUnique({ where: { profileId }, select: { provider: true } });
  if (existing) {
    if (existing.provider === null) {
      await transaction.profileSubscription.updateMany({ where: { profileId, provider: null }, data: { provider } });
    }
    return;
  }
  const profile = await transaction.profile.findUnique({
    where: { id: profileId },
    select: {
      subscriptionStatus: true,
      subscriptionNextDueDate: true,
      subscriptionCycle: true,
      hasPermanentSubscription: true,
      asaasSubscriptionId: true,
      asaasSubscriptionAccount: true,
    },
  });
  if (!profile) return;
  await transaction.profileSubscription.create({
    data: {
      profileId,
      provider,
      subscriptionStatus: profile.subscriptionStatus,
      subscriptionNextDueDate: profile.subscriptionNextDueDate,
      subscriptionCycle: profile.subscriptionCycle,
      hasPermanentSubscription: profile.hasPermanentSubscription,
      asaasSubscriptionId: profile.asaasSubscriptionId,
      asaasSubscriptionAccount: profile.asaasSubscriptionAccount,
    },
  });
}
