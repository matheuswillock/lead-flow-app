import { prisma } from "@/app/api/infra/data/prisma";
import type { Prisma } from "@prisma/client";

export type PastDueSubscriptionRow = {
  profileId: string;
  asaasSubscriptionId: string | null;
  subscriptionStartDate: Date | null;
  updatedAt: Date;
  profile: {
    email: string;
    fullName: string | null;
    supabaseId: string | null;
    timezone: string;
  };
};

export type PastDueSubscriptionForDunningRow = {
  profileId: string;
  asaasSubscriptionId: string | null;
  subscriptionStartDate: Date | null;
  subscriptionNextDueDate: Date | null;
  profile: {
    email: string;
    fullName: string | null;
    supabaseId: string | null;
    timezone: string;
    subscriptionNextDueDate: Date | null;
  };
};

class BillingEngineRepository {
  async findPastDueSubscriptions(params: {
    windowStart: Date;
    take: number;
  }): Promise<PastDueSubscriptionRow[]> {
    return prisma.profileSubscription.findMany({
      where: {
        subscriptionStatus: "past_due",
        hasPermanentSubscription: false,
        updatedAt: { lte: new Date(), gte: params.windowStart },
      },
      select: {
        profileId: true,
        asaasSubscriptionId: true,
        subscriptionStartDate: true,
        updatedAt: true,
        profile: {
          select: { email: true, fullName: true, supabaseId: true, timezone: true },
        },
      },
      take: params.take,
    });
  }

  /**
   * Quem está `past_due` e ainda na carência (vencimento efetivo depois de `graceStart`, que é hoje
   * menos 5 dias): destinatários dos avisos da carência. O conjunto é pequeno (só quem venceu nos
   * últimos dias), então basta a ordem estável por `profileId` e o cursor por ele. Quem tem
   * qualquer das duas datas já além do corte está em modo somente leitura e não recebe e-mail.
   */
  async findPastDueSubscriptionsInGrace(params: {
    take: number;
    graceStart: Date;
    afterProfileId?: string;
  }): Promise<PastDueSubscriptionForDunningRow[]> {
    return prisma.profileSubscription.findMany({
      where: {
        subscriptionStatus: "past_due",
        hasPermanentSubscription: false,
        AND: [
          {
            OR: [
              { subscriptionNextDueDate: { gt: params.graceStart } },
              { profile: { subscriptionNextDueDate: { gt: params.graceStart } } },
            ],
          },
          // Nenhuma das duas datas pode estar além do corte. Sem `NOT (... OR ...)`: em SQL, negar
          // uma comparação com data nula dá nulo e descartaria quem só tem a data no perfil.
          { OR: [{ subscriptionNextDueDate: null }, { subscriptionNextDueDate: { gt: params.graceStart } }] },
          {
            OR: [
              { profile: { subscriptionNextDueDate: null } },
              { profile: { subscriptionNextDueDate: { gt: params.graceStart } } },
            ],
          },
          ...(params.afterProfileId ? [{ profileId: { gt: params.afterProfileId } }] : []),
        ],
      },
      select: {
        profileId: true,
        asaasSubscriptionId: true,
        subscriptionStartDate: true,
        subscriptionNextDueDate: true,
        profile: {
          select: {
            email: true,
            fullName: true,
            supabaseId: true,
            timezone: true,
            subscriptionNextDueDate: true,
          },
        },
      },
      orderBy: { profileId: "asc" },
      take: params.take,
    });
  }

  /** A assinatura `past_due` de uma conta, no formato da carência, para o aviso de uma conta só. */
  async findPastDueSubscriptionForDunning(profileId: string): Promise<PastDueSubscriptionForDunningRow | null> {
    return prisma.profileSubscription.findFirst({
      where: { profileId, subscriptionStatus: "past_due", hasPermanentSubscription: false },
      select: {
        profileId: true,
        asaasSubscriptionId: true,
        subscriptionStartDate: true,
        subscriptionNextDueDate: true,
        profile: {
          select: {
            email: true,
            fullName: true,
            supabaseId: true,
            timezone: true,
            subscriptionNextDueDate: true,
          },
        },
      },
    });
  }

  /**
   * Dedupe do lembrete de inadimplência (T-20.28): já existe um aviso deste
   * degrau na timeline (SubscriptionChangeLog, append-only) desde o
   * vencimento atual? Filtra por `changeType` além do `eventType` porque
   * `reduced`/`cut` também são gravados pelo `PaymentValidationService` em
   * transições suspended/canceled (`lifecycleEventFromSubscriptionStatus`) —
   * sem o `changeType` um ciclo de atraso posterior pularia o e-mail
   * obrigatório (achado codex P2 no PR #1198).
   */
  async hasDelinquencyNoticeSince(params: {
    profileId: string;
    /** `null` para os avisos da carência, que não são transição de status (só o `changeType` os distingue). */
    eventType: "reduced" | "cut" | null;
    changeType: string;
    since: Date;
  }): Promise<boolean> {
    const found = await prisma.subscriptionChangeLog.findFirst({
      where: {
        profileId: params.profileId,
        eventType: params.eventType,
        changeType: params.changeType,
        createdAt: { gte: params.since },
      },
      select: { id: true },
    });
    return found !== null;
  }

  /**
   * Marca de dedupe do lembrete. Diferente de `logSubscriptionChange`, que
   * engole o erro num `catch` e só faz `console.error`: aqui a falha
   * **propaga**, senão o e-mail sai, a marca não é gravada e o cron reenvia
   * o mesmo aviso todo dia depois da janela de idempotência de 24h do
   * provedor (achado codex P2 no PR #1198).
   */
  async recordDelinquencyNotice(input: {
    profileId: string;
    eventType: "reduced" | "cut" | null;
    changeType: string;
    source: string;
    metadata: Prisma.InputJsonValue;
  }): Promise<void> {
    await prisma.subscriptionChangeLog.create({
      data: {
        profile: { connect: { id: input.profileId } },
        source: input.source,
        changeType: input.changeType,
        eventType: input.eventType,
        metadata: input.metadata,
      },
    });
  }

  async findProfileSubscriptionForPastDue(profileId: string) {
    return prisma.profileSubscription.findUnique({
      where: { profileId },
      select: {
        subscriptionStatus: true,
        updatedAt: true,
        asaasSubscriptionId: true,
      },
    });
  }

  async findProfileBillingDates(profileId: string) {
    return prisma.profile.findUnique({
      where: { id: profileId },
      select: { subscriptionStatus: true, updatedAt: true },
    });
  }

  async findAdhesionDiscount(adhesionId: string) {
    return prisma.backofficeAdhesion.findUnique({
      where: { id: adhesionId },
      select: {
        id: true,
        discountPercent: true,
        discountStatus: true,
        totalAmount: true,
        negotiatedTotalAmount: true,
      },
    });
  }

  async updateAdhesionDiscount(
    adhesionId: string,
    // Aceita as duas formas, como o próprio prisma.update: `discountApprovedByProfileId`
    // é FK de relação (discountApprovedBy), então só existe na variante Unchecked.
    data:
      | Prisma.BackofficeAdhesionUpdateInput
      | Prisma.BackofficeAdhesionUncheckedUpdateInput
  ) {
    return prisma.backofficeAdhesion.update({
      where: { id: adhesionId },
      data,
    });
  }

  async findProfileForTransition(profileId: string) {
    return prisma.profile.findUnique({
      where: { id: profileId },
      select: {
        id: true,
        asaasSubscriptionId: true,
        subscriptionId: true,
        subscription: { select: { id: true, asaasSubscriptionId: true, productId: true } },
        userTypeAssignment: {
          select: {
            accessStartsAt: true,
            accessExpiresAt: true,
            userType: { select: { slug: true } },
          },
        },
      },
    });
  }

  async findUserTypeBySlug(slug: string) {
    return prisma.profileUserType.findFirst({
      where: { slug },
      select: { id: true },
    });
  }

  async upsertUserTypeAssignment(params: {
    profileId: string;
    userTypeId: string;
    assignedByProfileId: string;
    accessStartsAt?: Date | null;
    accessExpiresAt?: Date | null;
  }) {
    return prisma.profileUserTypeAssignment.upsert({
      where: { profileId: params.profileId },
      create: {
        profileId: params.profileId,
        userTypeId: params.userTypeId,
        accessStartsAt: params.accessStartsAt ?? null,
        accessExpiresAt: params.accessExpiresAt ?? null,
        assignedByProfileId: params.assignedByProfileId,
      },
      update: {
        userTypeId: params.userTypeId,
        accessStartsAt: params.accessStartsAt ?? null,
        accessExpiresAt: params.accessExpiresAt ?? null,
        assignedByProfileId: params.assignedByProfileId,
      },
    });
  }

  async findProductsByFeatureSlugs(slugs: string[]) {
    return prisma.backofficeProduct.findMany({
      where: {
        isActive: true,
        OR: slugs.map((slug) => ({ featureSlugs: { has: slug } })),
      },
      select: { id: true, featureSlugs: true },
    });
  }

  async upsertUserProductSubscription(params: {
    profileId: string;
    productId: string;
  }) {
    return prisma.backofficeUserSubscription.upsert({
      where: {
        profileId_productId: {
          profileId: params.profileId,
          productId: params.productId,
        },
      },
      create: {
        profileId: params.profileId,
        productId: params.productId,
        status: "active",
        startDate: new Date(),
      },
      update: { status: "active" },
    });
  }

  async upsertProfileSubscriptionProduct(params: {
    profileId: string;
    productId: string;
  }) {
    return prisma.profileSubscription.upsert({
      where: { profileId: params.profileId },
      create: {
        profileId: params.profileId,
        productId: params.productId,
        subscriptionStatus: "active",
      },
      update: { productId: params.productId },
    });
  }

  async createChangeLog(data: Prisma.SubscriptionChangeLogCreateInput) {
    return prisma.subscriptionChangeLog.create({ data });
  }

  async runInTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}

export const billingEngineRepository = new BillingEngineRepository();
