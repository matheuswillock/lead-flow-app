import type { BillingPayer } from "@/lib/billing/billing-payer"

export type BillingGracePaymentMethod = "PIX" | "CREDIT_CARD"

/**
 * Cartão pelo Abacate Pay (checkout transparente). Enquanto o backend não envia este bloco, a
 * renovação aceita só PIX; quando enviar, a tela libera o cartão sem outra mudança no front.
 */
export type BillingGraceCardCheckout = {
  /** Provedor que tokeniza o cartão; escolhe o formulário no registro de cartões. */
  provider: string
  publicKey: string
  /** Dados do master já cadastrados, usados na validação do cartão (o provedor exige). */
  payer: { name: string; email: string; taxId: string; cellphone: string }
}

/** Usuário adicional da conta (operador ou manager, cobrados igual). */
export type BillingGraceBilledUser = { id: string; name: string; email: string; role: string }
/** Novo usuário adicional incluído na renovação de planos não anuais. */
export type BillingGraceAddedUserInput = { name: string; email: string; role: "operator" | "manager" }
/** Time ativo da conta do master. */
export type BillingGraceAccountTeam = { id: string; name: string }
/** Seleção de times e novos usuários na renovação. */
export type BillingGraceTeamSelection = {
  keptTeamIds: string[]
  keptAddonIds?: string[]
  addedTeamNames: string[]
  addedUsers?: BillingGraceAddedUserInput[]
}

/** Um prazo de renovação com o que está sendo cobrado nele (valores em reais). */
export type BillingGraceCycleQuote = {
  cycle: string
  label: string
  months: number
  periodStart: string
  periodEnd: string
  planPixTotal: number
  planCardTotal: number | null
  maxInstallments: number
  unlimitedUsers: boolean
  billedUsers: BillingGraceBilledUser[]
  /** Todos os usuários adicionais, para o master escolher quem manter. */
  accountUsers: BillingGraceBilledUser[]
  /** Todos os times ativos da conta, para o master escolher quais manter ou desativar. */
  accountTeams: BillingGraceAccountTeam[]
  billedTeams: { id?: string; name: string }[]
  extraUserPrice: number
  extraTeamPrice: number
  extraUsersTotal: number
  extraTeamsTotal: number
  billedAddons?: {
    id: string
    teamId: string
    teamName: string
    featureSlug: string
    label: string
    monthlyPrice: number
  }[]
  addonsTotal?: number
  pixTotal: number
  cardTotal: number | null
  /** A conta tem ilimitado hoje e perde ao renovar neste prazo. */
  losesUnlimitedUsers: boolean
}

export type BillingGraceProviderBranding = {
  provider: string
  label: string
  logoUrl: string | null
  logoAlt: string | null
}

export type BillingGracePaymentQuote = {
  payer: BillingPayer
  cycles: BillingGraceCycleQuote[]
  currentCycle: string | null
  hasUnlimitedUsers: boolean
  expiresAt: string
  paymentProvider?: BillingGraceProviderBranding | null
  cardCheckout?: BillingGraceCardCheckout | null
}

export type BillingGracePaymentRecord = {
  id: string
  /** pending (PIX aguardando ou cartão em análise), completed ou failed. */
  status: string
  /** Prazo cobrado neste pagamento. */
  cycle?: string
  amountCents: number
  effectivePriceCents: number
  method?: BillingGracePaymentMethod
  paymentInstructions: { brCode?: string; brCodeBase64?: string; expiresAt?: string; method?: string } | null
  failureReason?: string | null
}

export type BillingGraceCardInput = {
  payer: BillingPayer
  cycle: string
  keptUserIds: string[]
  keptTeamIds?: string[]
  addedTeamNames?: string[]
  addedUsers?: BillingGraceAddedUserInput[]
  cardToken: string
  installments: number
}

export interface IBillingGracePaymentState {
  isLoading: boolean;
  error: string | null;
  quote: BillingGracePaymentQuote | null
  payment: BillingGracePaymentRecord | null
}

export interface IBillingGracePaymentActions {
  load: () => Promise<void>;
  /** Gera o PIX do prazo escolhido, cobrando só os usuários e times mantidos/adicionados. */
  createPayment: (
    payer: BillingPayer,
    cycle: string,
    keptUserIds: string[],
    teamSelection?: BillingGraceTeamSelection,
  ) => Promise<void>
  createCardPayment: (input: BillingGraceCardInput) => Promise<void>
  refreshPayment: () => Promise<void>
  /** Volta ao formulário depois de um cartão recusado. */
  resetPayment: () => void
}

export interface IBillingGracePaymentContext extends IBillingGracePaymentState, IBillingGracePaymentActions {}
