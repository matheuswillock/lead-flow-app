import { prisma } from "@/app/api/infra/data/prisma"
import type { AsaasAccountId } from "@/lib/asaas"

export type LegacySubscriptionSnapshot = {
  asaasSubscriptionId: string
  asaasSubscriptionAccount: AsaasAccountId
  subscriptionCycle: string
  /** Ausente quando o evento não traz uma data válida: o vencimento gravado é mantido. */
  subscriptionNextDueDate?: Date
}

/**
 * Consultas do webhook do provedor antigo. Todas filtram pela conta do evento (C33): os ids
 * externos podem se repetir entre as contas.
 */
export class AsaasWebhookAccountRepository {
  async hasPendingOperator(checkoutSessionId: string, account: AsaasAccountId): Promise<boolean> {
    const row = await prisma.pendingOperator.findFirst({
      where: { paymentId: checkoutSessionId, asaasAccount: account },
      select: { id: true },
    })
    return Boolean(row)
  }

  async hasPendingAction(checkoutSessionId: string, account: AsaasAccountId): Promise<boolean> {
    const row = await prisma.pendingAction.findFirst({
      where: { checkoutId: checkoutSessionId, status: "pending", asaasAccount: account },
      select: { id: true },
    })
    return Boolean(row)
  }

  async findManagerId(customerId: string, account: AsaasAccountId): Promise<string | null> {
    const manager = await prisma.profile.findFirst({
      where: { asaasCustomerId: customerId, asaasCustomerAccount: account, role: "manager" },
      select: { id: true },
    })
    return manager?.id ?? null
  }

  async syncSubscription(profileId: string, snapshot: LegacySubscriptionSnapshot): Promise<void> {
    await prisma.profile.update({ where: { id: profileId }, data: snapshot })
  }
}

export const asaasWebhookAccountRepository = new AsaasWebhookAccountRepository()
