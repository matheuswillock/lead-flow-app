import { prisma } from "@/app/api/infra/data/prisma";
import { resolveEffectiveNextDueDate } from "@/lib/billing/delinquency-tier";
import { markAccountOnRouter } from "./markAccountOnRouter";

/** `dueDate` é o vencimento efetivo: o mais antigo entre a assinatura e o perfil (o acesso conta assim). */
export type RouterSubscriptionDue = { readonly profileId: string; readonly dueDate: Date };

export class ProviderRenewalRepository {
  /**
   * Assinaturas ativas do roteador (`provider` preenchido, ou seja, sem o Asaas para avisar o
   * atraso) cujo vencimento efetivo cai na janela. O efetivo é o mais antigo entre assinatura e
   * perfil, então nenhuma das duas datas pode estar antes do início da janela e pelo menos uma
   * precisa já ter vencido. Ordem estável por `profileId` para o cursor paginar.
   */
  async listActiveRouterSubscriptionsDueBetween(input: {
    dueSince: Date;
    dueUntil: Date;
    limit: number;
    afterProfileId?: string;
  }): Promise<RouterSubscriptionDue[]> {
    const rows = await prisma.profileSubscription.findMany({
      where: {
        subscriptionStatus: "active",
        hasPermanentSubscription: false,
        provider: { not: null },
        AND: [
          { OR: [{ subscriptionNextDueDate: null }, { subscriptionNextDueDate: { gte: input.dueSince } }] },
          {
            OR: [
              { profile: { subscriptionNextDueDate: null } },
              { profile: { subscriptionNextDueDate: { gte: input.dueSince } } },
            ],
          },
          {
            OR: [
              { subscriptionNextDueDate: { lte: input.dueUntil } },
              { profile: { subscriptionNextDueDate: { lte: input.dueUntil } } },
            ],
          },
        ],
        ...(input.afterProfileId ? { profileId: { gt: input.afterProfileId } } : {}),
      },
      select: {
        profileId: true,
        subscriptionNextDueDate: true,
        profile: { select: { subscriptionNextDueDate: true } },
      },
      orderBy: { profileId: "asc" },
      take: input.limit,
    });
    return rows.flatMap((row) => {
      const dueDate = resolveEffectiveNextDueDate(row.subscriptionNextDueDate, row.profile.subscriptionNextDueDate);
      return dueDate ? [{ profileId: row.profileId, dueDate }] : [];
    });
  }

  /**
   * Passa a conta de `active` para `past_due`, só se ela continua ativa com o mesmo vencimento
   * efetivo (um pagamento que avançou o vencimento no meio do caminho não é revertido). Devolve
   * se mudou.
   */
  async markPastDueIfStillDue(profileId: string, dueDate: Date): Promise<boolean> {
    return prisma.$transaction(async (transaction) => {
      const [subscription, profile] = await Promise.all([
        transaction.profileSubscription.findUnique({
          where: { profileId },
          select: { subscriptionStatus: true, subscriptionNextDueDate: true },
        }),
        transaction.profile.findUnique({ where: { id: profileId }, select: { subscriptionNextDueDate: true } }),
      ]);
      if (!subscription || subscription.subscriptionStatus !== "active") return false;
      const effective = resolveEffectiveNextDueDate(subscription.subscriptionNextDueDate, profile?.subscriptionNextDueDate);
      if (!effective || effective.getTime() !== dueDate.getTime()) return false;

      // A condição repete a data lida: se um pagamento a mudou nesse intervalo, nada é atualizado.
      const updated = await transaction.profileSubscription.updateMany({
        where: { profileId, subscriptionStatus: "active", subscriptionNextDueDate: subscription.subscriptionNextDueDate },
        data: { subscriptionStatus: "past_due" },
      });
      if (updated.count === 0) return false;
      await transaction.profile.updateMany({
        where: { id: profileId, subscriptionStatus: "active" },
        data: { subscriptionStatus: "past_due" },
      });
      return true;
    });
  }

  async markOnRouter(profileId: string, provider: string): Promise<void> {
    await prisma.$transaction((transaction) => markAccountOnRouter(transaction, profileId, provider));
  }
}

export const providerRenewalRepository = new ProviderRenewalRepository();
