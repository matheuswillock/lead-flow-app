import type { Output } from "@/lib/output"

export type ListClientInvoicesOptions = {
  page: number
  pageSize: number
  status?: string
  period?: string
  timezone?: string
}

export interface IBackofficeClientInvoicesUseCase {
  list(masterProfileId: string, options: ListClientInvoicesOptions): Promise<Output>
  getById(masterProfileId: string, invoiceId: string): Promise<Output>
  /** Tentativas de pagamento, avisos enviados e baixa externa da fatura. */
  getHistory(masterProfileId: string, invoiceId: string): Promise<Output>
}
