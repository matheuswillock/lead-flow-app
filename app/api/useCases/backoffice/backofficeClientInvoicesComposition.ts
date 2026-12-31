import { backofficeClientInvoicesRepository } from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/BackofficeClientInvoicesRepository"
import { BackofficePlatformUsersRepository } from "@/app/api/infra/data/repositories/backoffice/PlatformUsersRepository/BackofficePlatformUsersRepository"
import { backofficeSubscriptionChangeOrderRepository } from "@/app/api/infra/data/repositories/backoffice/SubscriptionChangeOrderRepository/BackofficeSubscriptionChangeOrderRepository"
import { BackofficeAdhesionRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/BackofficeAdhesionRepository"
import { invoiceExternalPaymentRepository } from "@/app/api/infra/data/repositories/invoiceExternalPayment/InvoiceExternalPaymentRepository"
import { listRemoteCustomerAccounts, resolveChargeHistory } from "@/app/api/infra/providers/chargeHistoryRegistry"
import { AdhesionInvoiceSource } from "@/app/api/services/backofficeInvoices/AdhesionInvoiceSource"
import { ExternalSettlementInvoiceSource } from "@/app/api/services/backofficeInvoices/ExternalSettlementInvoiceSource"
import { EmailInvoiceNotificationSource } from "@/app/api/services/backofficeInvoices/InvoiceNotificationSource"
import { PendingActionInvoiceSource } from "@/app/api/services/backofficeInvoices/PendingActionInvoiceSource"
import { ProviderChargeInvoiceSource } from "@/app/api/services/backofficeInvoices/ProviderChargeInvoiceSource"
import { PurchaseInvoiceSource } from "@/app/api/services/backofficeInvoices/PurchaseInvoiceSource"
import { RenewalInvoiceSource } from "@/app/api/services/backofficeInvoices/RenewalInvoiceSource"
import { BackofficeClientInvoicesUseCase } from "./BackofficeClientInvoicesUseCase"
import type { IBackofficeClientInvoicesUseCase } from "./IBackofficeClientInvoicesUseCase"

const adhesionRepository = new BackofficeAdhesionRepository()

export const backofficeClientInvoicesUseCase: IBackofficeClientInvoicesUseCase = new BackofficeClientInvoicesUseCase({
  masters: new BackofficePlatformUsersRepository(),
  attempts: backofficeClientInvoicesRepository,
  sources: [
    new ProviderChargeInvoiceSource({
      resolveHistory: resolveChargeHistory,
      async findCustomer({ master }) {
        const adhesions = await adhesionRepository.findByCreatedProfileId(master.id)
        return { adhesions, accounts: listRemoteCustomerAccounts(master, adhesions) }
      },
    }),
    new AdhesionInvoiceSource(backofficeClientInvoicesRepository),
    new RenewalInvoiceSource(backofficeClientInvoicesRepository),
    new PurchaseInvoiceSource(backofficeClientInvoicesRepository),
    new PendingActionInvoiceSource(backofficeClientInvoicesRepository),
    new ExternalSettlementInvoiceSource({
      listChangeOrderEvents: (masterId) =>
        backofficeSubscriptionChangeOrderRepository.listExternallyPaidByMaster(masterId),
      listProviderCharges: (masterId) => invoiceExternalPaymentRepository.listByProfileId(masterId),
    }),
  ],
  notificationSources: [new EmailInvoiceNotificationSource(backofficeClientInvoicesRepository)],
})
