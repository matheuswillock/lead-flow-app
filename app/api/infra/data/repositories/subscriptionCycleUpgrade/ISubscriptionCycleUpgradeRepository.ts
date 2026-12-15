import type { Prisma } from "@prisma/client"
import type { RenewalAccount } from "@/app/api/shared/billing/renewalQuote"

export type CycleUpgradeAccount = RenewalAccount & {
  accountId: string
  hasPermanentSubscription: boolean
  subscriptionStatus: string | null
}

export interface ISubscriptionCycleUpgradeRepository {
  /** `null` quando a sessão não é de um master. */
  findAccount(supabaseId: string): Promise<CycleUpgradeAccount | null>
  /** Cancela os upgrades ainda abertos do master, para existir só uma cobrança de upgrade por vez. */
  cancelOpenUpgrades(masterId: string): Promise<void>
  createUpgradeAction(input: { masterId: string; payload: Prisma.InputJsonValue }): Promise<{ id: string }>
}
