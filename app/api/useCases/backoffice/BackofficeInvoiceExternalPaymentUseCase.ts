import { mayHaveRecordedExternalPayment } from "@/lib/billing/external-payment"
import { buildPaymentProofPath, validatePaymentProof } from "@/lib/billing/payment-proof"
import { Output } from "@/lib/output"
import { getFullUrl } from "@/lib/utils/app-url"
import type { IPaymentProofStorageService } from "@/app/api/services/paymentProof/IPaymentProofStorageService"
import type {
  IBackofficeInvoiceExternalPaymentUseCase,
  InvoiceExternalPaymentInput,
} from "./IBackofficeInvoiceExternalPaymentUseCase"
import type { BackofficeAuditActor, IBackofficePlatformUsersUseCase } from "./IBackofficePlatformUsersUseCase"
import {
  executeMarkLocalInvoicePaidExternally,
  type LocalInvoiceExternalPaymentDeps,
} from "./markLocalInvoicePaidExternally"

export type BackofficeInvoiceExternalPaymentDependencies = {
  readonly proofs: IPaymentProofStorageService
  /** Faturas de provedor consultado remotamente e ações pendentes. */
  readonly platformUsers: Pick<IBackofficePlatformUsersUseCase, "markMasterUserInvoicePaidExternally">
  /** Renovações, parcelas de adesão e compras registradas no nosso banco. */
  readonly localInvoices: LocalInvoiceExternalPaymentDeps
}

const PROOF_FILE_NAME = /^[\w-]+\.(pdf|jpg|png|webp)$/

const failure = (message: string) => new Output(false, [], [message], null)

/** Baixa externa de qualquer fatura em aberto do cliente, com o comprovante enviado pelo operador. */
export class BackofficeInvoiceExternalPaymentUseCase implements IBackofficeInvoiceExternalPaymentUseCase {
  constructor(private readonly dependencies: BackofficeInvoiceExternalPaymentDependencies) {}

  async markPaid(
    masterProfileId: string,
    invoiceId: string,
    { proofFile, ...input }: InvoiceExternalPaymentInput,
    actor: BackofficeAuditActor
  ): Promise<Output> {
    if (!input.reference?.trim()) return failure("Informe a referência do pagamento externo")
    if (!proofFile) return this.settle(masterProfileId, invoiceId, input, actor)

    const refusal = validatePaymentProof(proofFile)
    if (refusal) return failure(refusal)
    const uploaded = await this.dependencies.proofs.upload(masterProfileId, proofFile)
    if (!uploaded.success) return failure(uploaded.error)

    const proofUrl = getFullUrl(buildPaymentProofPath(masterProfileId, uploaded.fileName))
    const output = await this.settle(masterProfileId, invoiceId, { ...input, proofUrl }, actor)
    if (!output.isValid && !mayHaveRecordedExternalPayment(output.result)) {
      await this.discardProof(masterProfileId, uploaded.fileName)
    }
    return output
  }

  async getProofUrl(masterProfileId: string, fileName: string): Promise<Output> {
    if (!PROOF_FILE_NAME.test(fileName)) return failure("Comprovante não encontrado")
    const url = await this.dependencies.proofs.createDownloadUrl(masterProfileId, fileName)
    return url ? new Output(true, [], [], { url }) : failure("Comprovante não encontrado")
  }

  private async settle(
    masterProfileId: string,
    invoiceId: string,
    input: Omit<InvoiceExternalPaymentInput, "proofFile">,
    actor: BackofficeAuditActor
  ): Promise<Output> {
    const local = await executeMarkLocalInvoicePaidExternally(
      { masterProfileId, invoiceId, input, actor },
      this.dependencies.localInvoices
    )
    if (local.handled) return local.output
    return this.dependencies.platformUsers.markMasterUserInvoicePaidExternally(
      masterProfileId,
      local.invoiceId,
      input,
      actor
    )
  }

  private async discardProof(masterProfileId: string, fileName: string): Promise<void> {
    try {
      await this.dependencies.proofs.delete(masterProfileId, fileName)
    } catch (error) {
      console.error("[BackofficeInvoiceExternalPaymentUseCase][discardProof]", { masterProfileId, fileName, error })
    }
  }
}
