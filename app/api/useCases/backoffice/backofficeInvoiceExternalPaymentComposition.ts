import { backofficeAdhesionPaymentRepository } from "@/app/api/infra/data/repositories/backofficeAdhesionPayment/BackofficeAdhesionPaymentRepository"
import { backofficeClientInvoicesRepository } from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/BackofficeClientInvoicesRepository"
import { BackofficePlatformUsersRepository } from "@/app/api/infra/data/repositories/backoffice/PlatformUsersRepository/BackofficePlatformUsersRepository"
import { billingGracePaymentRepository } from "@/app/api/infra/data/repositories/billingGracePayment/BillingGracePaymentRepository"
import { paymentProofStorageService } from "@/app/api/services/paymentProof/PaymentProofStorageService"
import { createPaymentOwnerSettlement } from "@/app/api/services/PaymentProviderPayment/paymentOwnerSettlementComposition"
import { resolvePaymentQueryProvider } from "@/app/api/useCases/paymentProviderPayment/paymentProviderPaymentComposition"
import { platformCheckoutUseCase } from "@/app/api/useCases/platformCheckout/PlatformCheckoutUseCase"
import { PAYMENT_PROVIDER_OWNER_TYPES } from "@/lib/payment-provider/owner-types"
import { BackofficeInvoiceExternalPaymentUseCase } from "./BackofficeInvoiceExternalPaymentUseCase"
import { backofficePlatformUsersUseCase } from "./BackofficePlatformUsersUseCase"
import type { IBackofficeInvoiceExternalPaymentUseCase } from "./IBackofficeInvoiceExternalPaymentUseCase"

const platformUsersRepository = new BackofficePlatformUsersRepository()

export const backofficeInvoiceExternalPaymentUseCase: IBackofficeInvoiceExternalPaymentUseCase =
  new BackofficeInvoiceExternalPaymentUseCase({
    proofs: paymentProofStorageService,
    platformUsers: backofficePlatformUsersUseCase,
    localInvoices: {
      invoices: backofficeClientInvoicesRepository,
      renewals: billingGracePaymentRepository,
      async queryProviderStatus({ externalId, method, ...selection }) {
        const provider = await resolvePaymentQueryProvider(selection)
        return provider.getStatus({ externalId, method })
      },
      async settleRenewal(settlement) {
        await createPaymentOwnerSettlement().settleConfirmed({
          ownerType: PAYMENT_PROVIDER_OWNER_TYPES.BILLING_GRACE_PAYMENT,
          ...settlement,
        })
      },
      async settleInstallment({ adhesionId, ledgerIndex, externalPayment }) {
        const { backofficeAdhesionService } = await import(
          "@/app/api/services/backofficeAdhesion/BackofficeAdhesionService"
        )
        return backofficeAdhesionService.markInstallmentPaidExternally({
          adhesionId,
          installment: { ledgerIndex },
          externalPayment,
          // Só chega aqui parcela sem cobrança emitida.
          cancelCharge: async () => ({ ok: true }),
        })
      },
      async supersedePendingAdhesionPayments(adhesionId) {
        await backofficeAdhesionPaymentRepository.supersedePending(adhesionId)
      },
      applyPurchase: (input) => platformCheckoutUseCase.applyExternalPayment(input),
      async findBuyerEmail(masterProfileId) {
        return (await platformUsersRepository.findMasterUserBillingById(masterProfileId))?.email ?? null
      },
      async notifySale(sale) {
        const { emitPurchaseConfirmedNotification } = await import(
          "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
        )
        await emitPurchaseConfirmedNotification(sale)
      },
    },
  })
