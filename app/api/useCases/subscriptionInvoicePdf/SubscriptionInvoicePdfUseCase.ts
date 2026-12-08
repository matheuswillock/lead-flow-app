import { Output } from "@/lib/output";
import type { ISubscriptionInvoicePdfRepository } from "@/app/api/infra/data/repositories/subscriptionInvoicePdf/ISubscriptionInvoicePdfRepository";
import type {
  IInvoicePdfService,
  InvoicePdfBillingSummary,
  InvoicePdfInvoiceInfo,
  InvoicePdfSubscriptionInfo,
} from "@/app/api/services/invoicePdf/IInvoicePdfService";
import type { GenerateInvoicePdfInput, ISubscriptionInvoicePdfUseCase } from "./ISubscriptionInvoicePdfUseCase";

export interface ISubscriptionInvoiceSource {
  getSubscription(supabaseId: string): Promise<Output>;
  getInvoices(supabaseId: string): Promise<Output>;
}

interface RawInvoiceRecord {
  id: string;
  invoiceNumber?: string | null;
  status: string;
  value: number;
  dueDate: string;
  paymentDate?: string | null;
  description: string;
  billingType: string;
}

interface RawSubscriptionRecord {
  id?: string | null;
  status?: string | null;
  cycleLabel?: string | null;
  nextDueDate?: string | null;
  subscriptionStartedAt?: string | null;
  description?: string | null;
  customer?: { name?: string | null; email?: string | null } | null;
  creditCard?: { creditCardBrand?: string | null; creditCardNumber?: string | null } | null;
  billingSummary?: InvoicePdfBillingSummary | null;
}

function buildSafeFileName(invoice: InvoicePdfInvoiceInfo): string {
  const rawCode = invoice.invoiceNumber || invoice.id;
  const safeCode = rawCode.replace(/[^a-zA-Z0-9_-]/g, "-");
  return `fatura-corretor-studio-${safeCode}.pdf`;
}

export class SubscriptionInvoicePdfUseCase implements ISubscriptionInvoicePdfUseCase {
  constructor(
    private readonly repository: ISubscriptionInvoicePdfRepository,
    private readonly invoiceSource: ISubscriptionInvoiceSource,
    private readonly pdfService: IInvoicePdfService,
  ) {}

  async execute(input: GenerateInvoicePdfInput): Promise<Output> {
    if (!input.supabaseId || !input.invoiceId) {
      return new Output(false, [], ["ID do usuário e ID da fatura são obrigatórios"], null);
    }

    const [customer, invoicesOutput, subscriptionOutput] = await Promise.all([
      this.repository.findBillingCustomerBySupabaseId(input.supabaseId),
      this.invoiceSource.getInvoices(input.supabaseId),
      this.invoiceSource.getSubscription(input.supabaseId),
    ]);

    if (!customer) {
      return new Output(false, [], ["Usuário não encontrado"], null);
    }

    if (!invoicesOutput.isValid) {
      return new Output(
        false,
        [],
        invoicesOutput.errorMessages?.length ? invoicesOutput.errorMessages : ["Erro ao consultar faturas"],
        null,
      );
    }

    const invoices = Array.isArray(invoicesOutput.result)
      ? (invoicesOutput.result as RawInvoiceRecord[])
      : [];
    const targetInvoice = invoices.find((inv) => inv.id === input.invoiceId);

    if (!targetInvoice) {
      return new Output(false, [], ["Fatura não encontrada"], null);
    }

    const subscription =
      subscriptionOutput.isValid && subscriptionOutput.result
        ? (subscriptionOutput.result as RawSubscriptionRecord)
        : null;

    const subscriptionInfo: InvoicePdfSubscriptionInfo | null = subscription
      ? {
          id: subscription.id ?? null,
          status: subscription.status ?? null,
          cycleLabel: subscription.cycleLabel ?? null,
          nextDueDate: subscription.nextDueDate ?? null,
          startedAt: subscription.subscriptionStartedAt ?? null,
          description: subscription.description ?? null,
          creditCard: subscription.creditCard
            ? {
                brand: subscription.creditCard.creditCardBrand ?? null,
                last4: subscription.creditCard.creditCardNumber ?? null,
              }
            : null,
        }
      : null;

    const invoiceInfo: InvoicePdfInvoiceInfo = {
      id: targetInvoice.id,
      invoiceNumber: targetInvoice.invoiceNumber ?? null,
      status: targetInvoice.status,
      value: Number(targetInvoice.value) || 0,
      dueDate: targetInvoice.dueDate,
      paymentDate: targetInvoice.paymentDate ?? null,
      description: targetInvoice.description,
      billingType: targetInvoice.billingType,
    };

    const mergedCustomer = {
      ...customer,
      name: customer.name || subscription?.customer?.name || subscription?.customer?.email || "-",
      email: customer.email || subscription?.customer?.email || "-",
    };

    const pdfBytes = await this.pdfService.generate({
      invoice: invoiceInfo,
      customer: mergedCustomer,
      subscription: subscriptionInfo,
      billingSummary: subscription?.billingSummary ?? null,
    });

    return new Output(true, [], [], {
      pdfBytes,
      fileName: buildSafeFileName(invoiceInfo),
    });
  }
}
