import type { ExternalPaymentInput } from "../../../../features/context/BackofficeClientDetailsTypes"
import type { BackofficeClientInvoiceDetails, InvoiceHistory } from "../context/BackofficeClientInvoiceDetailsTypes"

export interface IBackofficeClientInvoiceDetailsService {
  getById(masterId: string, invoiceId: string): Promise<BackofficeClientInvoiceDetails>
  getHistory(masterId: string, invoiceId: string): Promise<InvoiceHistory>
  notifyStatusEmail(masterId: string, invoiceId: string): Promise<{ message: string }>
  updateInvoice(
    masterId: string,
    invoiceId: string,
    data: { value: number; dueDate: string }
  ): Promise<void>
  deleteInvoice(masterId: string, invoiceId: string): Promise<{ message: string }>
  markPaidExternally(
    masterId: string,
    invoiceId: string,
    input: ExternalPaymentInput
  ): Promise<{ message: string }>
}
