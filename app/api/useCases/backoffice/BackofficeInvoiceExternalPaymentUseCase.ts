import { buildPaymentProofPath, PAYMENT_PROOF_MAX_FILES, validatePaymentProof } from "@/lib/billing/payment-proof"
import { Output } from "@/lib/output"
import { getFullUrl } from "@/lib/utils/app-url"
import type { IPaymentProofStorageService } from "@/app/api/services/paymentProof/IPaymentProofStorageService"
import type {
  IBackofficeInvoiceExternalPaymentUseCase,
  InvoiceExternalPaymentInput,
} from "./IBackofficeInvoiceExternalPaymentUseCase"
import type {
  BackofficeAuditActor,
  BackofficeExternalPaymentInput,
  IBackofficePlatformUsersUseCase,
} from "./IBackofficePlatformUsersUseCase"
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

/** O id do cliente vira pasta no bucket: sem barra nem ponto. */
const FOLDER_NAME = /^[\w-]+$/

const failure = (message: string) => new Output(false, [], [message], null)

/** Baixa externa de qualquer fatura em aberto do cliente, com os comprovantes enviados pelo operador. */
export class BackofficeInvoiceExternalPaymentUseCase implements IBackofficeInvoiceExternalPaymentUseCase {
  constructor(private readonly dependencies: BackofficeInvoiceExternalPaymentDependencies) {}

  async markPaid(
    masterProfileId: string,
    invoiceId: string,
    { proofFileNames = [], ...input }: InvoiceExternalPaymentInput,
    actor: BackofficeAuditActor
  ): Promise<Output> {
    if (!input.reference?.trim()) return failure("Informe a referência do pagamento externo")
    const fileNames = [...new Set(proofFileNames)]
    if (fileNames.length === 0) return this.settle(masterProfileId, invoiceId, input, actor)
    if (fileNames.length > PAYMENT_PROOF_MAX_FILES) {
      return failure(`Anexe no máximo ${PAYMENT_PROOF_MAX_FILES} comprovantes`)
    }

    const stored = await Promise.all(fileNames.map((fileName) => this.getProofUrl(masterProfileId, fileName)))
    if (stored.some((proof) => !proof.isValid)) return failure("Um dos comprovantes não foi recebido. Anexe-o de novo")

    const [proofUrl, ...additionalProofUrls] = fileNames.map((fileName) =>
      getFullUrl(buildPaymentProofPath(masterProfileId, fileName))
    )
    return this.settle(masterProfileId, invoiceId, { ...input, proofUrl, additionalProofUrls }, actor)
  }

  async uploadProof(masterProfileId: string, file: File): Promise<Output> {
    if (!FOLDER_NAME.test(masterProfileId)) return failure("Cliente não encontrado")
    const refusal = validatePaymentProof(file)
    if (refusal) return failure(refusal)
    const uploaded = await this.dependencies.proofs.upload(masterProfileId, file)
    return uploaded.success ? new Output(true, [], [], { fileName: uploaded.fileName }) : failure(uploaded.error)
  }

  async getProofUrl(masterProfileId: string, fileName: string): Promise<Output> {
    if (!FOLDER_NAME.test(masterProfileId) || !PROOF_FILE_NAME.test(fileName)) return failure("Comprovante não encontrado")
    const url = await this.dependencies.proofs.createDownloadUrl(masterProfileId, fileName)
    return url ? new Output(true, [], [], { url }) : failure("Comprovante não encontrado")
  }

  private async settle(
    masterProfileId: string,
    invoiceId: string,
    input: BackofficeExternalPaymentInput,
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
}
