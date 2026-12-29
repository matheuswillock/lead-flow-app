import type { Output } from "@/lib/output"
import type { BackofficeAuditActor } from "./IBackofficePlatformUsersUseCase"

export type InvoiceExternalPaymentInput = {
  reference: string
  /** Comprovante enviado pelo operador; tem prioridade sobre `proofUrl`. */
  proofFile?: File | null
  proofUrl?: string | null
  paidAt?: string | null
}

export interface IBackofficeInvoiceExternalPaymentUseCase {
  /** Registra que a fatura foi paga fora da plataforma e aplica o que o pagamento libera. */
  markPaid(
    masterProfileId: string,
    invoiceId: string,
    input: InvoiceExternalPaymentInput,
    actor: BackofficeAuditActor
  ): Promise<Output>
  /** `result.url` é um link temporário para o comprovante. */
  getProofUrl(masterProfileId: string, fileName: string): Promise<Output>
}
