import { Output } from "@/lib/output"
import type { RenewalAddedUserInput } from "@/app/api/shared/billing/renewalQuote"
import type { BillingGraceTermsAcceptance } from "@/app/api/services/BillingGracePayment/IBillingGracePaymentService"
import type { BillingPayer } from "@/lib/billing/billing-payer"

export interface IBillingGracePaymentUseCase {
  getQuote(supabaseId: string): Promise<Output>
  createPixPayment(input: BillingGraceTermsAcceptance & {
    supabaseId: string
    idempotencyKey: string
    payer: BillingPayer
    cycle: string
    keptUserIds?: string[]
    keptTeamIds?: string[]
    addedTeamNames?: string[]
    addedUsers?: RenewalAddedUserInput[]
  }): Promise<Output>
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
  }): Promise<Output>
  getPayment(input: { id: string; supabaseId: string }): Promise<Output>
}
