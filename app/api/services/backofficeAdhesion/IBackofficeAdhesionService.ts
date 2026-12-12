import type {
  BackofficeAdhesionBillingCycle,
  BackofficeAdhesionStatus,
} from "@prisma/client"
import type { BackofficeAdhesionTokenValidationStatus } from "@/lib/backoffice-adhesions/adhesion-token-validation"
import type { AsaasAccountId } from "@/lib/asaas"
import type { BillingType, CardCheckoutProvider } from "@/lib/payment-methods/availability"
import type {
  SelfCheckoutCouponQuote,
  SelfCheckoutCouponQuoteRequest,
  SelfCheckoutOptionsDTO,
  SelfCheckoutRequest,
  SelfCheckoutResponse,
} from "@/lib/self-checkout/contracts"

/** `provider`: o roteador escolhe quem cobra; `ledger`: parcelas já emitidas seguem o checkout legado. */
export type AdhesionPixCheckoutMode = "provider" | "ledger"

export interface BackofficeAdhesionPixCheckoutInput {
  fullName: string
  email: string
  phone: string
  cpfCnpj: string
}

/** Aceite dos documentos legais exigido nas jornadas públicas de cobrança; o serviço grava o carimbo no lead. */
export interface BackofficeAdhesionTermsAcceptance {
  termsAccepted: true
}

export type BackofficeAdhesionPixCheckoutRequest = BackofficeAdhesionPixCheckoutInput & BackofficeAdhesionTermsAcceptance

export interface BackofficeAdhesionCardCheckoutInput extends BackofficeAdhesionTermsAcceptance {
  /** Token de uso único (ctok_) do abacatepay.js; vale 60 s. Nunca número ou CVV do cartão. */
  cardToken: string
  installments: number
  payer: BackofficeAdhesionPixCheckoutInput
}

export interface BackofficeAdhesionProviderPaymentInput {
  paidAt: Date
  providerPaymentId: string
  /** Linha de backoffice_adhesion_payments que o provider confirmou. */
  adhesionPaymentId: string
  /** Valor confirmado pelo provider, em centavos (webhook/consulta); null = não informado. */
  amountInCents: number | null
}

export interface BackofficeAdhesionAdditionalUser {
  name: string
  email: string
  role: "manager" | "backoffice" | "operator"
  functions: ("SDR" | "CLOSER")[]
}

export interface BackofficeAdhesionAdditionalTeam {
  name: string
}

export interface BackofficeAdhesionCreateInput {
  leadId: string
  fullName: string
  phone?: string | null
  email?: string | null
  cpfCnpj?: string | null
  productId?: string | null
  cycle: BackofficeAdhesionBillingCycle
  extraTeams: number
  extraUsers: number
  billingType?: "PIX" | "CREDIT_CARD" | "EXTERNAL" | null
  sdrBackofficeUserId?: string | null
  closerBackofficeUserId?: string | null
  activationMode?: "checkout" | "external_paid"
  /** Parcelas (0-based) já pagas fora do Asaas. */
  externalInstallmentIndexes?: number[]
  userType?: "common" | "member_pro" | "associate" | "guest"
  accessExpiresAt?: string | null
  sponsorMasterId?: string | null
  multiskillEnabled?: boolean
  hasUnlimitedUsers?: boolean
  additionalUsers?: BackofficeAdhesionAdditionalUser[]
  additionalTeams?: BackofficeAdhesionAdditionalTeam[]
}

export interface BackofficeAdhesionUpdateInput {
  fullName?: string
  phone?: string
  email?: string | null
  cpfCnpj?: string | null
  productId?: string | null
  cycle?: BackofficeAdhesionBillingCycle
  extraTeams?: number
  extraUsers?: number
  billingType?: "PIX" | "CREDIT_CARD" | "EXTERNAL" | null
  activationMode?: "checkout" | "external_paid"
  sdrBackofficeUserId?: string | null
  closerBackofficeUserId?: string | null
  hasUnlimitedUsers?: boolean
}

export interface BackofficeAdhesionCheckoutInput extends BackofficeAdhesionTermsAcceptance {
  fullName: string
  email: string
  phone: string
  cpfCnpj: string
  postalCode: string
  address: string
  addressNumber: string
  neighborhood: string
  complement?: string | null
  city: string
  state: string
  billingType: "PIX" | "CREDIT_CARD"
  installments?: number
  creditCard?: {
    holderName: string
    number: string
    expiryMonth: string
    expiryYear: string
    ccv: string
  }
  remoteIp?: string
}

export interface BackofficeAdhesionDTO {
  id: string
  leadId: string
  leadName: string
  fullName: string
  phone: string
  cpfCnpj: string | null
  email: string | null
  sdrBackofficeUserId: string | null
  closerBackofficeUserId: string | null
  status: BackofficeAdhesionStatus
  cycle: BackofficeAdhesionBillingCycle
  modules: string[]
  extraTeams: number
  extraUsers: number
  monthlyBaseAmount: number
  monthlyExtraTeamsAmount: number
  monthlyExtraUsersAmount: number
  monthlyTotalAmount: number
  totalAmount: number
  expiresAt: string
  createdAt: string
  paidAt: string | null
  billingType: string | null
  asaasPaymentId: string | null
  productId: string | null
  hasUnlimitedUsers?: boolean
  multiskillEnabled?: boolean
  accountProvisioned: boolean
  hasExternalActivation: boolean
}

export interface BackofficeAdhesionPublicDTO {
  id: string
  fullName: string
  phone: string
  cpfCnpj: string | null
  email: string | null
  billingType: "PIX" | "CREDIT_CARD" | null
  status: BackofficeAdhesionStatus
  cycle: BackofficeAdhesionBillingCycle
  cycleLabel: string
  cycleMonths: number
  modules: string[]
  /** Nome do produto contratado (ex.: "Corretor Studio - On"); `null` quando não resolvido. */
  productName: string | null
  /** Preço mensal do usuário/time adicional neste ciclo; `null` quando o ciclo não os precifica. */
  extraUserMonthlyPrice: number | null
  extraTeamMonthlyPrice: number | null
  /** Valor do produto sozinho (sem adicionais) em cada forma de pagamento: é o que as opções mostram. */
  productPixTotalAmount: number
  productCardTotalAmount: number
  /** O lead ainda pode escolher usuários e times adicionais (adesão pendente, sem pagamento por fora). */
  canEditExtras: boolean
  extraTeams: number
  extraUsers: number
  monthlyBaseAmount: number
  monthlyExtraTeamsAmount: number
  monthlyExtraUsersAmount: number
  monthlyTotalAmount: number
  totalAmount: number
  maxInstallments: number
  pixMonthlyTotalAmount: number
  pixTotalAmount: number
  creditCardMonthlyTotalAmount: number
  creditCardTotalAmount: number
  maxCardInstallments: number
  installmentSplitMode: "EQUAL" | "CUSTOM" | null
  installmentSchedule: number[]
  remainingBalance: number
  chargeAmount: number
  /** Provedor e chave pública que montam o campo de cartão; `null` esconde o cartão. */
  cardCheckout: CardCheckoutProvider | null
  /** Valor único dos adicionais no período inteiro; `null` nas adesões do cadastro administrativo. */
  extrasTotalAmount: number | null
  /** Adesão criada pelo auto-checkout público (`extrasTotalAmount` preenchido). */
  isSelfCheckout: boolean
  /** Empresa do lead (nome fantasia ou razão social); `null` quando não informada. */
  companyName: string | null
  /** Métodos que podem ser oferecidos agora (cartão some enquanto indisponível). */
  availableBillingTypes: BillingType[]
  /** Quem cobra o PIX desta adesão: define o endpoint do checkout. */
  pixCheckoutMode: AdhesionPixCheckoutMode
  createdAt: string
  paidAt: string | null
  expiresAt: string
}

export interface BackofficeAdhesionPaymentDTO {
  adhesionId: string
  paymentId: string | null
  /** Chave do provider que gerou esta cobrança; ausente = cobrança legada do ledger. */
  provider?: string
  status: BackofficeAdhesionStatus
  billingType: string | null
  amount: number
  invoiceUrl: string | null
  bankSlipUrl: string | null
  pix?: {
    encodedImage: string
    payload: string
    expirationDate: string | null
  }
  boleto?: {
    bankSlipUrl: string | null
    identificationField: string
    barCode: string
    dueDate: string | null
  }
}

export interface BackofficeAdhesionOptionsDTO {
  leads: Array<{
    id: string
    name: string
    email: string | null
    phone: string | null
    cpfCnpj: string | null
    status: string
    sdrBackofficeUserId: string | null
    closerBackofficeUserId: string | null
  }>
  sdrOptions: Array<{ id: string; name: string; email: string }>
  closerOptions: Array<{ id: string; name: string; email: string }>
  sponsorOptions: Array<{ id: string; name: string; email: string }>
  /** Formas de pagamento oferecidas agora; o cartão some enquanto indisponível. */
  availableBillingTypes: BillingType[]
  productVariants: Array<{
    id: string
    name: string
    featureSlugs: string[]
    isDefault: boolean
    availableCycles: BackofficeAdhesionBillingCycle[]
    installmentByCycle: Partial<
      Record<
        BackofficeAdhesionBillingCycle,
        {
          splitMode: "EQUAL" | "CUSTOM"
          maxInstallments: number
          schedule: number[]
          cardTotal: number | null
        }
      >
    >
    pricesByCycle: Partial<
      Record<
        BackofficeAdhesionBillingCycle,
        {
          pixMonthlyPrice: number | null
          cardMonthlyPrice: number | null
        }
      >
    >
  }>
  pricing: {
    cycles: Record<
      BackofficeAdhesionBillingCycle,
      {
        baseMonthlyPrice: number
        extraTeamPrice: number
        extraUserPrice: number
        pixBaseMonthlyPrice: number | null
        cardBaseMonthlyPrice: number | null
      }
    >
  }
}

export interface BackofficeAdhesionListDTO {
  items: BackofficeAdhesionDTO[]
  pagination: {
    page: number
    pageSize: number
    totalItems: number
    totalPages: number
    hasNextPage: boolean
    hasPreviousPage: boolean
  }
}

export interface BackofficeAdhesionCreationResult {
  adhesion: BackofficeAdhesionDTO
  publicUrl: string | null
  expiresAt: string
  activationMode?: "checkout" | "external_paid"
}


export interface BackofficeAdhesionTokenError {
  tokenStatus: Exclude<BackofficeAdhesionTokenValidationStatus, "valid">
}

export interface BackofficeAdhesionPaymentWebhookInput {
  id?: string
  status?: string
  billingType?: string
  customer?: string
  externalReference?: string
  invoiceUrl?: string
  bankSlipUrl?: string
  dueDate?: string
  paymentDate?: string
  clientPaymentDate?: string
  confirmedDate?: string
  value?: number
}

export interface IBackofficeAdhesionService {
  list(input: {
    page: number
    pageSize: number
    status?: BackofficeAdhesionStatus
    query?: string
  }): Promise<BackofficeAdhesionListDTO>
  getOptions(): Promise<BackofficeAdhesionOptionsDTO>
  /** Ciclos com PIX do CRM padrão e ativo, lidos do banco; sem autenticação (checkout público). */
  getSelfCheckoutOptions(): Promise<SelfCheckoutOptionsDTO>
  /**
   * Cria a adesão do auto-checkout sem operador: ledger vazio (segue no Abacate PIX), sem e-mail
   * de checkout. Lança `SelfCheckoutError` (ACCOUNT_EXISTS, CYCLE_UNAVAILABLE).
   */
  createSelfCheckout(input: SelfCheckoutRequest): Promise<SelfCheckoutResponse>
  /** Simula o cupom para o ciclo e a forma de pagamento. Lança `SelfCheckoutError` (COUPON_INVALID, CYCLE_UNAVAILABLE). */
  quoteSelfCheckoutCoupon(input: SelfCheckoutCouponQuoteRequest): Promise<SelfCheckoutCouponQuote>
  create(
    input: BackofficeAdhesionCreateInput,
    createdByBackofficeUserId: string | null
  ): Promise<BackofficeAdhesionCreationResult>
  update(id: string, input: BackofficeAdhesionUpdateInput): Promise<BackofficeAdhesionDTO>
  deletePending(id: string): Promise<void>
  resend(id: string): Promise<BackofficeAdhesionCreationResult>
  resendInvite(id: string): Promise<{ email: string }>
  getPendingInvoiceUrls(id: string): Promise<{
    invoices: Array<{ installmentIndex: number; amount: number; invoiceUrl: string }>
  }>
  getPublicUrl(id: string): Promise<{ publicUrl: string; expiresAt: string }>
  getPublicDetails(token: string): Promise<BackofficeAdhesionPublicDTO | BackofficeAdhesionTokenError>
  /** O lead escolhe usuários e times adicionais; o valor é recalculado no servidor pelo cadastro dos adicionais. */
  updatePublicExtras(
    token: string,
    input: { extraUsers: number; extraTeams: number }
  ): Promise<BackofficeAdhesionPublicDTO | BackofficeAdhesionTokenError>
  createCheckout(
    token: string,
    input: BackofficeAdhesionCheckoutInput
  ): Promise<BackofficeAdhesionPaymentDTO | BackofficeAdhesionTokenError>
  createPixCheckout(
    token: string,
    input: BackofficeAdhesionPixCheckoutRequest,
    idempotencyKey: string
  ): Promise<BackofficeAdhesionPaymentDTO | BackofficeAdhesionTokenError>
  /**
   * Cartão transparente do Abacate: cobra o total de cartão da adesão (cupom e adicionais já gravados) em
   * `installments` parcelas. Idempotente pela chave; recusa lança mensagem genérica.
   */
  createCardCheckout(
    token: string,
    input: BackofficeAdhesionCardCheckoutInput,
    idempotencyKey: string
  ): Promise<BackofficeAdhesionPaymentDTO | BackofficeAdhesionTokenError>
  getPaymentStatus(
    token: string,
    options?: { sync?: boolean }
  ): Promise<BackofficeAdhesionPaymentDTO | BackofficeAdhesionTokenError>
  /**
   * Efeito de domínio de um pagamento confirmado pelo provider: marca a adesão como paga e
   * provisiona a conta. Idempotente — pode ser repetido pelo webhook, pelo cron de reparo
   * e pela reconciliação.
   */
  markPaidFromProvider(
    adhesionId: string,
    input: BackofficeAdhesionProviderPaymentInput
  ): Promise<void>
  processPaymentWebhook(
    event: string,
    payment: BackofficeAdhesionPaymentWebhookInput,
    account: AsaasAccountId,
    options?: { deferEmailDelivery?: boolean }
  ): Promise<{ processed: boolean; adhesionId?: string }>
}
