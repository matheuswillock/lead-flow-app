export type PublicAdhesionStatusKey =
  | "pending"
  | "paid"
  | "overdue"
  | "expired"
  | "canceled"

export type PublicAdhesionBillingCycleKey = "monthly" | "quarterly" | "quadrimester" | "semiannual" | "annual"
export type PublicAdhesionBillingType = "PIX" | "CREDIT_CARD"

export interface PublicAdhesionPixInput {
  fullName: string
  email: string
  phone: string
  cpfCnpj: string
  idempotencyKey: string
}

export interface PublicAdhesionDetails {
  id: string
  fullName: string
  phone: string
  cpfCnpj: string | null
  email: string | null
  billingType: PublicAdhesionBillingType | null
  status: PublicAdhesionStatusKey
  cycle: PublicAdhesionBillingCycleKey
  cycleLabel: string
  cycleMonths: number
  modules: string[]
  productName: string | null
  /** Preço mensal do usuário/time adicional neste ciclo; `null` quando o ciclo não os precifica. */
  extraUserMonthlyPrice: number | null
  extraTeamMonthlyPrice: number | null
  /** Valor do produto sozinho em cada forma de pagamento (sem adicionais). */
  productPixTotalAmount: number
  productCardTotalAmount: number
  /** O lead ainda pode escolher usuários e times adicionais neste checkout. */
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
  /** Métodos oferecidos agora; o cartão some enquanto indisponível. */
  availableBillingTypes: PublicAdhesionBillingType[]
  /** Adesão já ativada: parcelas vencidas cobradas agora (`chargeAmount` = `amount`); `null` = adesão inteira. */
  installmentCharge?: { installmentNumbers: number[]; installmentCount: number; amount: number } | null
  /** Valor único dos adicionais no período; `null` nas adesões do cadastro administrativo. */
  extrasTotalAmount?: number | null
  /** Verdadeiro quando a adesão nasceu no auto-checkout público (`/checkout`). */
  isSelfCheckout?: boolean
  /** Empresa contratante (nome fantasia ou razão social) informada no auto-checkout. */
  companyName?: string | null
  /** Provedor e chave pública que montam o campo de cartão; `null` esconde o cartão. */
  cardCheckout?: { provider: string; publicKey: string } | null
  createdAt: string
  paidAt: string | null
  expiresAt: string
}

export interface PublicAdhesionCheckoutInput {
  fullName: string
  email: string
  phone: string
  cpfCnpj: string
  postalCode: string
  address: string
  addressNumber: string
  neighborhood: string
  complement: string | null
  city: string
  state: string
  billingType: PublicAdhesionBillingType
  installments?: number
  /** Token `ctok_` do abacatepay.js: cartão do Abacate Pay (o número nunca passa pelo servidor). */
  cardToken?: string
  /** Legado: cartão do Asaas no fluxo compartilhado (links do cadastro administrativo). */
  creditCard?: {
    holderName: string
    number: string
    expiryMonth: string
    expiryYear: string
    ccv: string
  }
}

/** Cobrança no cartão do Abacate Pay com o token gerado no navegador. */
export interface PublicAdhesionCardInput {
  cardToken: string
  installments: number
  payer: { fullName: string; email: string; phone: string; cpfCnpj: string }
  idempotencyKey: string
}

export interface PublicAdhesionPayment {
  adhesionId: string
  paymentId: string | null
  /** Chave do provider; ausente = cobrança legada do ledger. */
  provider?: string
  status: PublicAdhesionStatusKey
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
