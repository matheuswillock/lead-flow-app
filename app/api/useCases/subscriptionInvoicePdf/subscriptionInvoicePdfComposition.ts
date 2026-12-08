import { subscriptionInvoicePdfRepository } from "@/app/api/infra/data/repositories/subscriptionInvoicePdf/SubscriptionInvoicePdfRepository";
import { invoicePdfService } from "@/app/api/services/invoicePdf/InvoicePdfService";
import { subscriptionManagementUseCase } from "@/app/api/useCases/subscriptionManagement/SubscriptionManagementUseCase";
import { SubscriptionInvoicePdfUseCase } from "./SubscriptionInvoicePdfUseCase";

export const subscriptionInvoicePdfUseCase = new SubscriptionInvoicePdfUseCase(
  subscriptionInvoicePdfRepository,
  subscriptionManagementUseCase,
  invoicePdfService,
);
