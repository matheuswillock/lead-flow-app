import { backofficeAdhesionService } from "@/app/api/services/backofficeAdhesion/BackofficeAdhesionService"
import { subscriptionCycleUpgradeRepository } from "@/app/api/infra/data/repositories/subscriptionCycleUpgrade/SubscriptionCycleUpgradeRepository"
import { getFullUrl } from "@/lib/utils/app-url"
import { SubscriptionCycleUpgradeUseCase } from "./SubscriptionCycleUpgradeUseCase"

/** O upgrade usa os mesmos prazos e preços do checkout de contratação e da renovação. */
export const subscriptionCycleUpgradeUseCase = new SubscriptionCycleUpgradeUseCase({
  repository: subscriptionCycleUpgradeRepository,
  loadCycleOptions: async () => (await backofficeAdhesionService.getSelfCheckoutOptions()).cycles,
  checkoutUrl: (pendingActionId) => getFullUrl(`/addon-checkout/${pendingActionId}`),
})
