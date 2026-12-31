import type { InvoiceExternalPayment } from "@prisma/client"
import type { AsaasAccountId } from "@/lib/asaas"

export type RegisterInvoiceExternalPaymentInput = {
  profileId: string
  asaasPaymentId: string
  asaasAccount: AsaasAccountId
  asaasSubscriptionId: string | null
  amount: number
  dueDate: Date | null
  description: string | null
  reference: string
  proofUrl: string | null
  additionalProofUrls: string[]
  operatorId: string
  paidAt: Date
  /** Quando verdadeiro, a baixa também renova a assinatura do master (renovação recorrente). */
  renewSubscription: boolean
  /** Cancela a cobrança aberta no Asaas; roda antes do commit e, se falhar, a baixa inteira é desfeita. */
  cancelCharge: () => Promise<{ ok: true } | { ok: false; error: string }>
  now: Date
}

export type RegisterInvoiceExternalPaymentResult = {
  /** Falso quando a cobrança já tinha baixa registrada (nada foi alterado). */
  created: boolean
  /** Novo vencimento da assinatura, quando a baixa a renovou. */
  renewedUntil: Date | null
  /** Erro do cancelamento no Asaas; quando presente, nada foi gravado. */
  cancelError?: string
}

export interface IInvoiceExternalPaymentRepository {
  findByPaymentId(
    asaasPaymentId: string,
    account: AsaasAccountId
  ): Promise<InvoiceExternalPayment | null>
  listByProfileId(profileId: string): Promise<InvoiceExternalPayment[]>
  /** Grava a baixa e, se pedido, renova a assinatura na mesma transação. Idempotente por cobrança. */
  register(input: RegisterInvoiceExternalPaymentInput): Promise<RegisterInvoiceExternalPaymentResult>
}
