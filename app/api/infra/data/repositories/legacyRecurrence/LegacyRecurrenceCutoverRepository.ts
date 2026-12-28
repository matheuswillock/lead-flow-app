import type { AsaasAccount, Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type { LegacyChargeOwner } from "@/app/api/useCases/payments/PaymentValidationUseCase"
import { logSubscriptionChange } from "@/lib/billing/logSubscriptionChange"
import { hasRealSubscriptionId } from "@/lib/payment-methods/existing-card-subscriber"
import type {
  LegacyRecurrenceCandidate,
  LegacyRecurrenceCutoverStore,
} from "@/app/api/useCases/providerRenewal/LegacyRecurrenceCutoverUseCase"

const RENEWABLE_STATUSES = new Set(["active", "past_due"])

/** Vencimento `AAAA-MM-DD` gravado como meia-noite UTC do dia, como o resto do faturamento. */
const dueDateFromKey = (cycleKey: string) => new Date(`${cycleKey}T00:00:00.000Z`)

const todayKey = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })

type CutoverRow = {
  recurrenceId: string
  externalAccountContext: string
  createdAt: Date
  stoppedAt: Date | null
  routedCycleKey: string | null
  notifiedAt: Date | null
}

const cutoverSelect = {
  recurrenceId: true,
  externalAccountContext: true,
  createdAt: true,
  stoppedAt: true,
  routedCycleKey: true,
  notifiedAt: true,
} as const

/** Lê e grava o repasse da recorrência antiga de cada conta (tabela `legacy_recurrence_cutovers`). */
export class LegacyRecurrenceCutoverRepository implements LegacyRecurrenceCutoverStore {
  /**
   * `provider` é a chave do provedor dono das recorrências antigas, vinda do registro.
   * `onAccountChanged` roda depois que o acesso da conta mudou (a composição invalida o cache).
   */
  constructor(
    private readonly provider: string,
    private readonly onAccountChanged: (profileId: string) => void = () => {},
  ) {}

  /**
   * Contas master com recorrência antiga real, renovável e ainda não acompanhada, mais as já
   * acompanhadas cuja verificação venceu e as repassadas sem aviso. Ordem por `profileId` para o
   * cursor paginar.
   */
  async listDue(input: { today: string; limit: number; afterProfileId?: string }): Promise<LegacyRecurrenceCandidate[]> {
    const profiles = await prisma.profile.findMany({
      where: {
        role: "manager",
        hasPermanentSubscription: false,
        ...(input.afterProfileId ? { id: { gt: input.afterProfileId } } : {}),
        OR: [
          {
            legacyRecurrenceCutover: { is: null },
            OR: [
              { subscription: { is: { provider: null, asaasSubscriptionId: { not: null }, hasPermanentSubscription: false } } },
              { subscription: { is: null }, asaasSubscriptionId: { not: null } },
            ],
          },
          {
            legacyRecurrenceCutover: {
              is: {
                OR: [
                  { routedAt: null, nextCheckOn: { lte: input.today } },
                  { routedAt: { not: null }, notifiedAt: null },
                ],
              },
            },
          },
        ],
      },
      select: {
        id: true,
        subscriptionStatus: true,
        asaasSubscriptionId: true,
        asaasSubscriptionAccount: true,
        subscription: {
          select: { subscriptionStatus: true, asaasSubscriptionId: true, asaasSubscriptionAccount: true },
        },
        legacyRecurrenceCutover: { select: cutoverSelect },
      },
      orderBy: { id: "asc" },
      take: input.limit,
    })

    return profiles.flatMap((profile): LegacyRecurrenceCandidate[] => {
      const row = profile.legacyRecurrenceCutover
      if (row) return [this.toCandidate(profile.id, row)]

      const pointer = profile.subscription?.asaasSubscriptionId
        ? { id: profile.subscription.asaasSubscriptionId, context: profile.subscription.asaasSubscriptionAccount }
        : { id: profile.asaasSubscriptionId, context: profile.asaasSubscriptionAccount }
      const status = profile.subscription?.subscriptionStatus ?? profile.subscriptionStatus
      if (!hasRealSubscriptionId(pointer.id) || !status || !RENEWABLE_STATUSES.has(status)) return []
      return [
        {
          profileId: profile.id,
          recurrenceId: pointer.id,
          externalAccountContext: pointer.context,
          observedFrom: input.today,
          stoppedAt: null,
          routedCycleKey: null,
          notifiedAt: null,
        },
      ]
    })
  }

  async acquireLease(candidate: LegacyRecurrenceCandidate, owner: string, until: Date): Promise<boolean> {
    await prisma.legacyRecurrenceCutover.upsert({
      where: { profileId: candidate.profileId },
      create: {
        profileId: candidate.profileId,
        provider: this.provider,
        recurrenceId: candidate.recurrenceId,
        externalAccountContext: candidate.externalAccountContext,
        nextCheckOn: candidate.observedFrom,
      },
      update: {},
    })
    const now = new Date()
    const claimed = await prisma.legacyRecurrenceCutover.updateMany({
      where: {
        profileId: candidate.profileId,
        OR: [{ leaseExpiresAt: null }, { leaseExpiresAt: { lt: now } }],
      },
      data: { leaseOwner: owner, leaseExpiresAt: until, attemptCount: { increment: 1 } },
    })
    return claimed.count === 1
  }

  async releaseLease(
    profileId: string,
    owner: string,
    outcome: { nextCheckOn?: string | null; error?: string | null },
  ): Promise<void> {
    await prisma.legacyRecurrenceCutover.updateMany({
      where: { profileId, leaseOwner: owner },
      data: {
        leaseOwner: null,
        leaseExpiresAt: null,
        lastError: outcome.error ? outcome.error.slice(0, 500) : null,
        ...(outcome.nextCheckOn !== undefined ? { nextCheckOn: outcome.nextCheckOn } : {}),
      },
    })
  }

  async markStopped(profileId: string): Promise<void> {
    await prisma.legacyRecurrenceCutover.updateMany({
      where: { profileId, stoppedAt: null },
      data: { stoppedAt: new Date() },
    })
  }

  /**
   * Passa a conta ao provedor ativo devendo o ciclo `cycleKey`: grava o provedor na assinatura,
   * o vencimento do ciclo devido e `past_due` em quem estava ativo, para a carência e a página de
   * renovação valerem. Conta cujo ponteiro está só no perfil ganha a linha da assinatura espelhando
   * o perfil (mesma regra do corte na regularização).
   */
  async routeOwedCycle(profileId: string, input: { provider: string; cycleKey: string }): Promise<void> {
    const dueDate = dueDateFromKey(input.cycleKey)
    const previousStatus = await prisma.$transaction(async (transaction) => {
      const [subscription, profile] = await Promise.all([
        transaction.profileSubscription.findUnique({
          where: { profileId },
          select: { subscriptionStatus: true, provider: true },
        }),
        transaction.profile.findUnique({
          where: { id: profileId },
          select: {
            subscriptionStatus: true,
            subscriptionCycle: true,
            hasPermanentSubscription: true,
            asaasSubscriptionId: true,
            asaasSubscriptionAccount: true,
          },
        }),
      ])
      if (!profile) throw new Error("Conta do repasse não encontrada")
      const current = subscription?.subscriptionStatus ?? profile.subscriptionStatus
      const nextStatus = current === "active" ? "past_due" : current

      if (subscription) {
        await transaction.profileSubscription.update({
          where: { profileId },
          data: {
            provider: subscription.provider ?? input.provider,
            subscriptionNextDueDate: dueDate,
            ...(nextStatus ? { subscriptionStatus: nextStatus } : {}),
          },
        })
      } else {
        await transaction.profileSubscription.create({
          data: {
            profileId,
            provider: input.provider,
            subscriptionStatus: nextStatus,
            subscriptionNextDueDate: dueDate,
            subscriptionCycle: profile.subscriptionCycle,
            hasPermanentSubscription: profile.hasPermanentSubscription,
            asaasSubscriptionId: profile.asaasSubscriptionId,
            asaasSubscriptionAccount: profile.asaasSubscriptionAccount,
          },
        })
      }
      await transaction.profile.update({
        where: { id: profileId },
        data: {
          subscriptionNextDueDate: dueDate,
          ...(profile.subscriptionStatus === "active" ? { subscriptionStatus: "past_due" as const } : {}),
        },
      })
      await transaction.legacyRecurrenceCutover.update({
        where: { profileId },
        data: { routedAt: new Date(), routedCycleKey: input.cycleKey, routedProvider: input.provider },
      })
      return current
    })

    this.onAccountChanged(profileId)
    if (previousStatus === "active") {
      await logSubscriptionChange({
        profileId,
        source: "LegacyRecurrenceCutoverUseCase",
        changeType: "overdue",
        eventType: "overdue",
        before: { subscriptionStatus: "active" },
        after: { subscriptionStatus: "past_due" },
        metadata: { cycleKey: input.cycleKey, provider: input.provider },
      })
    }
  }

  async markNotified(profileId: string): Promise<void> {
    await prisma.legacyRecurrenceCutover.updateMany({
      where: { profileId, notifiedAt: null },
      data: { notifiedAt: new Date() },
    })
  }

  /**
   * Repasse feito pela regularização (o master já pagou o ciclo no provedor ativo): grava o
   * repasse sem ciclo devido e sem aviso pendente, para o cron não repetir nada.
   */
  async markSettledByRouter(profileId: string, provider: string): Promise<void> {
    const now = new Date()
    await prisma.legacyRecurrenceCutover.updateMany({
      where: { profileId, routedAt: null },
      data: { routedAt: now, routedProvider: provider, notifiedAt: now, nextCheckOn: null },
    })
  }

  /**
   * Recorrência antiga da conta, acompanhada ou não, para o corte feito na regularização. Quem diz
   * que o corte terminou é `routedAt`: o `provider` da assinatura é gravado já no pagamento, antes
   * do corte, e não prova que a recorrência antiga parou.
   */
  async findCandidate(profileId: string): Promise<LegacyRecurrenceCandidate | null> {
    const [row, subscription, profile] = await Promise.all([
      prisma.legacyRecurrenceCutover.findUnique({ where: { profileId }, select: { ...cutoverSelect, routedAt: true } }),
      prisma.profileSubscription.findUnique({
        where: { profileId },
        select: { asaasSubscriptionId: true, asaasSubscriptionAccount: true },
      }),
      prisma.profile.findUnique({
        where: { id: profileId },
        select: { asaasSubscriptionId: true, asaasSubscriptionAccount: true },
      }),
    ])
    if (row) return row.routedAt ? null : this.toCandidate(profileId, row)
    const pointer = subscription?.asaasSubscriptionId
      ? { id: subscription.asaasSubscriptionId, context: subscription.asaasSubscriptionAccount }
      : { id: profile?.asaasSubscriptionId ?? null, context: profile?.asaasSubscriptionAccount ?? "primary" }
    if (!hasRealSubscriptionId(pointer.id)) return null
    return {
      profileId,
      recurrenceId: pointer.id,
      externalAccountContext: pointer.context,
      observedFrom: todayKey(),
      stoppedAt: null,
      routedCycleKey: null,
      notifiedAt: null,
    }
  }

  /** A recorrência já teve a emissão parada pelo repasse: eventos de status dela não mudam a conta. */
  async isHandedOver(recurrenceId: string, externalAccountContext: string): Promise<boolean> {
    const row = await prisma.legacyRecurrenceCutover.findFirst({
      where: { recurrenceId, externalAccountContext, stoppedAt: { not: null } },
      select: { id: true },
    })
    return Boolean(row)
  }

  /**
   * A conta dona dessa cobrança antiga já paga por um provedor do roteador (`provider` gravado na
   * assinatura)? Procura pela recorrência e, em cobrança avulsa, pelo cliente do provedor antigo.
   */
  async isOwnedByActiveProvider(owner: LegacyChargeOwner): Promise<boolean> {
    const account = owner.accountContext as AsaasAccount
    const pointers: Prisma.ProfileSubscriptionWhereInput[] = []
    if (owner.recurrenceId) {
      pointers.push(
        { asaasSubscriptionId: owner.recurrenceId, asaasSubscriptionAccount: account },
        { profile: { asaasSubscriptionId: owner.recurrenceId, asaasSubscriptionAccount: account } },
      )
    }
    if (owner.customerId) {
      pointers.push({ profile: { asaasCustomerId: owner.customerId, asaasCustomerAccount: account } })
    }
    if (pointers.length === 0) return false
    const row = await prisma.profileSubscription.findFirst({
      where: { provider: { not: null }, OR: pointers },
      select: { id: true },
    })
    return Boolean(row)
  }

  async isProfileHandedOver(profileId: string): Promise<boolean> {
    const row = await prisma.legacyRecurrenceCutover.findFirst({
      where: { profileId, stoppedAt: { not: null } },
      select: { id: true },
    })
    return Boolean(row)
  }

  private toCandidate(profileId: string, row: CutoverRow): LegacyRecurrenceCandidate {
    return {
      profileId,
      recurrenceId: row.recurrenceId,
      externalAccountContext: row.externalAccountContext,
      observedFrom: row.createdAt.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }),
      stoppedAt: row.stoppedAt,
      routedCycleKey: row.routedCycleKey,
      notifiedAt: row.notifiedAt,
    }
  }
}
