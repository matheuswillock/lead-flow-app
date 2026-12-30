import type { BackofficePayment } from "@prisma/client"
import type { AsaasAccountId } from "@/lib/asaas"
import type { ExternalPaymentRecord } from "@/lib/billing/external-payment"
import type { PaymentProviderEnvironment } from "@/lib/payment-provider/types"

export interface CreateBackofficePaymentInput {
  id: string
  clientId: string
  billingType?: string
  amount: number
  dueDate?: Date
  description?: string
  asaasPaymentId?: string
  /** Chave do provedor que cobrou; null/omitido = cobrança legada, anterior ao rastreamento por provedor. */
  provider?: string
  status?: string
  invoiceUrl?: string
  pixQrCode?: string
  pixPayload?: string
  createdByProfileId?: string
}

export interface UpdateBackofficePaymentExtra {
  invoiceUrl?: string
  pixQrCode?: string
  pixPayload?: string
}

/** Última tentativa de cobrança do provedor (AbacatePay) desta cobrança avulsa. */
export interface BackofficePaymentProviderAttempt {
  id: string
  ownerType: string
  ownerId: string
  provider: string
  environment: PaymentProviderEnvironment
  externalAccountContext: string
  externalId: string | null
  status: string
  paymentInstructions: unknown
}

export interface IBackofficePaymentRepository {
  create(data: CreateBackofficePaymentInput): Promise<BackofficePayment>
  findMany(params?: { clientId?: string; status?: string }): Promise<BackofficePayment[]>
  findById(id: string): Promise<BackofficePayment | null>
  /**
   * Filtra por conta (E4 de [[10 — Fundações Multi-conta — Backend]], C33):
   * o mesmo `asaasPaymentId` pode existir nas duas contas durante a janela
   * dual — sem o filtro, um evento da conta errada atualiza o pagamento da
   * outra.
   */
  findByAsaasPaymentId(
    asaasPaymentId: string,
    account: AsaasAccountId
  ): Promise<BackofficePayment | null>
  updateStatus(
    id: string,
    status: string,
    extra?: UpdateBackofficePaymentExtra
  ): Promise<BackofficePayment>
  /**
   * Grava a baixa externa só enquanto a cobrança está pendente ou vencida; devolve `false` quando
   * ela já foi paga/cancelada (nada é gravado). Repetir enquanto aberta substitui o registro.
   */
  recordExternalPayment(id: string, externalPayment: ExternalPaymentRecord): Promise<boolean>
  findLatestProviderAttempt(id: string): Promise<BackofficePaymentProviderAttempt | null>
}
