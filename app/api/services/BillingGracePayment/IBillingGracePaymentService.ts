import type { BillingGracePayment } from "@prisma/client"
import type { PaymentProviderKey } from "@/lib/payment-provider/types"
import type { RenewalAddedUserInput, RenewalCycleQuote } from "@/app/api/shared/billing/renewalQuote"
import type { ResolvedCheckoutProviderBranding } from "@/app/api/shared/billing/resolveCheckoutProviderBranding"
import type { BillingPayer } from "@/lib/billing/billing-payer"

/** Renovação: o master escolhe o prazo; cada prazo traz quem e o que está sendo cobrado. */
export type BillingGracePaymentQuote = {
  payer: BillingPayer
  cycles: RenewalCycleQuote[]
  currentCycle: string | null
  /** A conta tem usuários ilimitados hoje (anual ou concedido pelo time interno). */
  hasUnlimitedUsers: boolean
  expiresAt: string
  /** Identidade do provider responsável pelo checkout, configurada no backoffice. */
  paymentProvider?: ResolvedCheckoutProviderBranding | null
  /** Cartão na renovação; `null` enquanto a cobrança no cartão não estiver ligada. */
  cardCheckout: {
    provider: PaymentProviderKey
    publicKey: string
    payer: { name: string; email: string; taxId: string; cellphone: string }
  } | null
}

/** Carimbo do aceite dos termos na renovação; a rota grava o mesmo par que o add-on grava. */
export type BillingGraceTermsAcceptance = { termsAcceptedAt: string; termsVersion: string }

export interface IBillingGracePaymentService {
  getQuote(supabaseId: string): Promise<BillingGracePaymentQuote>
  createPixPayment(input: BillingGraceTermsAcceptance & {
    supabaseId: string
    idempotencyKey: string
    payer: BillingPayer
    cycle: string
    /** Usuários adicionais que o master mantém; ausente = todos. */
    keptUserIds?: string[]
    /** Times existentes que o master mantém; ausente = todos. */
    keptTeamIds?: string[]
    /** Novos times adicionados na renovação. */
    addedTeamNames?: string[]
    /** Novos usuários adicionais incluídos na renovação (planos não anuais). */
    addedUsers?: RenewalAddedUserInput[]
  }): Promise<BillingGracePayment>
  createCardPayment(input: BillingGraceTermsAcceptance & {
    supabaseId: string
    idempotencyKey: string
    payer: BillingPayer
    cycle: string
    keptUserIds?: string[]
    keptTeamIds?: string[]
    addedTeamNames?: string[]
    addedUsers?: RenewalAddedUserInput[]
    cardToken: string
    installments: number
  }): Promise<BillingGracePayment>
  getPayment(input: { id: string; supabaseId: string }): Promise<BillingGracePayment>
}
