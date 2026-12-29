import type { Output } from "@/lib/output"
import type { BackofficeAuditActor } from "./IBackofficePlatformUsersUseCase"

export type InvoiceExternalPaymentInput = {
  reference: string
  /** Comprovantes já enviados por `uploadProof`; têm prioridade sobre `proofUrl`. */
  proofFileNames?: readonly string[]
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
  /** Guarda um comprovante antes da baixa; `result.fileName` identifica o arquivo em `markPaid`. */
  uploadProof(masterProfileId: string, file: File): Promise<Output>
  /** `result.url` é um link temporário para o comprovante. */
  getProofUrl(masterProfileId: string, fileName: string): Promise<Output>
}
