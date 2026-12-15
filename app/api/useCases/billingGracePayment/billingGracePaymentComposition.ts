import { backofficeAdhesionService } from "@/app/api/services/backofficeAdhesion/BackofficeAdhesionService"
import { BillingGracePaymentService } from "@/app/api/services/BillingGracePayment/BillingGracePaymentService"
import { createLegacyAsaasRenewalCutover } from "@/app/api/useCases/providerRenewal/legacyAsaasCutoverComposition"
import { BillingGracePaymentUseCase } from "./BillingGracePaymentUseCase"

/** A renovação usa os mesmos prazos e preços do checkout de contratação. */
const billingGracePaymentService = new BillingGracePaymentService(
  async () => (await backofficeAdhesionService.getSelfCheckoutOptions()).cycles,
  createLegacyAsaasRenewalCutover(),
  {
    // Import dinâmico: o envio de e-mail só carrega quando há usuário revogado para avisar.
    async notify(notice) {
      const { renewalRevokedUsersNotifier } = await import("./renewalRevokedUsersComposition")
      await renewalRevokedUsersNotifier.notify(notice)
    },
  },
)

export function getBillingGracePaymentUseCase() {
  return new BillingGracePaymentUseCase(billingGracePaymentService)
}
