import { prisma } from "@/app/api/infra/data/prisma"
import type { Prisma } from "@prisma/client"
import { billingGracePaymentRepository } from "@/app/api/infra/data/repositories/billingGracePayment/BillingGracePaymentRepository"
import type {
  CycleUpgradeAccount,
  ISubscriptionCycleUpgradeRepository,
} from "./ISubscriptionCycleUpgradeRepository"

class SubscriptionCycleUpgradeRepository implements ISubscriptionCycleUpgradeRepository {
  async findAccount(supabaseId: string): Promise<CycleUpgradeAccount | null> {
    // Mesma leitura da renovação (times, usuários adicionais, prazo e vencimento); só master passa.
    const account = await billingGracePaymentRepository.findAccountContext(supabaseId)
    if (!account) return null

    const profile = await prisma.profile.findUnique({
      where: { id: account.accountId },
      select: { subscriptionStatus: true },
    })

    return {
      accountId: account.accountId,
      hasPermanentSubscription: account.hasPermanentSubscription,
      subscriptionStatus: profile?.subscriptionStatus ?? null,
      extraUsers: account.extraUsers,
      teams: account.teams,
      hasManualUnlimitedUsers: account.hasManualUnlimitedUsers,
      currentCycle: account.currentCycle,
      currentDueDate: account.currentDueDate,
    }
  }

  async cancelOpenUpgrades(masterId: string): Promise<void> {
    await prisma.pendingAction.updateMany({
      where: { masterId, actionType: "upgrade_subscription_cycle", status: "pending" },
      data: { status: "canceled" },
    })
  }

  async createUpgradeAction(input: { masterId: string; payload: Prisma.InputJsonValue }): Promise<{ id: string }> {
    return prisma.pendingAction.create({
      data: {
        masterId: input.masterId,
        actionType: "upgrade_subscription_cycle",
        status: "pending",
        payload: input.payload,
      },
      select: { id: true },
    })
  }
}

export const subscriptionCycleUpgradeRepository = new SubscriptionCycleUpgradeRepository()
