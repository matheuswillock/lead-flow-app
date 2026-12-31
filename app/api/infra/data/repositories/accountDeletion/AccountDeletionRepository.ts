import { prisma } from "@/app/api/infra/data/prisma"
import { setLeadAuditContext } from "@/lib/leads/lead-audit-context"
import type {
  AccountForDeletion,
  IAccountDeletionRepository,
  SoftDeleteAccountOptions,
} from "./IAccountDeletionRepository"
import { clearAccountPersonalDataTx, softDeleteProfileTx } from "./softDeleteCascade"

/** Interativa: a remoção das contas de login (HTTP externo) pode levar alguns segundos. */
const ACCOUNT_DELETION_TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 }

export class AccountDeletionRepository implements IAccountDeletionRepository {
  async findAccountForDeletion(supabaseId: string): Promise<AccountForDeletion | null> {
    const profile = await prisma.profile.findFirst({
      where: { supabaseId, deletedAt: null },
      select: { id: true, email: true, isMaster: true, subscription: { select: { asaasSubscriptionId: true } } },
    })
    if (!profile) return null

    const operators = profile.isMaster
      ? await prisma.profile.findMany({
          where: { managerId: profile.id, deletedAt: null },
          select: { supabaseId: true },
        })
      : []
    const operatorSubscriptions = profile.isMaster
      ? await prisma.profileSubscription.findMany({
          where: { profile: { managerId: profile.id } },
          select: { asaasSubscriptionId: true },
        })
      : []

    const operatorAuthIds = operators.map((operator) => operator.supabaseId).filter((id): id is string => !!id)

    return {
      profileId: profile.id,
      email: profile.email,
      isMaster: profile.isMaster,
      subscriptionAsaasIds: [
        profile.subscription?.asaasSubscriptionId ?? null,
        ...operatorSubscriptions.map((sub) => sub.asaasSubscriptionId),
      ],
      authUserIds: [supabaseId, ...operatorAuthIds],
    }
  }

  async softDeleteAccount(
    input: { profileId: string; actorProfileId: string },
    options: SoftDeleteAccountOptions = {},
  ): Promise<void> {
    const now = new Date()

    await prisma.$transaction(async (tx) => {
      // Primeira escrita da transação: o trigger de auditoria precisa do autor já definido.
      await setLeadAuditContext(tx, { actorProfileId: input.actorProfileId, source: "app" })

      const profile = await tx.profile.findFirst({
        where: { id: input.profileId, deletedAt: null },
        select: { id: true, isMaster: true },
      })
      if (!profile) {
        throw new Error("Conta não encontrada ou já excluída")
      }

      if (profile.isMaster) {
        const operators = await tx.profile.findMany({
          where: { managerId: profile.id, deletedAt: null },
          select: { id: true },
        })
        for (const operator of operators) {
          await softDeleteProfileTx(tx, { profileId: operator.id, actorProfileId: input.actorProfileId, now })
          await clearAccountPersonalDataTx(tx, operator.id)
        }
        await tx.pendingOperator.deleteMany({ where: { managerId: profile.id } })
      }

      await softDeleteProfileTx(tx, { profileId: profile.id, actorProfileId: input.actorProfileId, now })
      await clearAccountPersonalDataTx(tx, profile.id)

      await options.beforeCommit?.()
    }, ACCOUNT_DELETION_TX_OPTIONS)
  }
}

export const accountDeletionRepository = new AccountDeletionRepository()
