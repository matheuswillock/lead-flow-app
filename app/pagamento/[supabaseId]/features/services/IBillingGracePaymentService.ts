import type { BillingPayer } from "@/lib/billing/billing-payer"
import type {
  BillingGraceCardInput,
  BillingGracePaymentQuote,
  BillingGracePaymentRecord,
  BillingGraceTeamSelection,
} from "../context/BillingGracePaymentTypes"

export interface IBillingGracePaymentService {
  getQuote(supabaseId: string): Promise<BillingGracePaymentQuote>
  createPayment(
    supabaseId: string,
    idempotencyKey: string,
    payer: BillingPayer,
    cycle: string,
    keptUserIds: string[],
    teamSelection?: BillingGraceTeamSelection
  ): Promise<BillingGracePaymentRecord>
  createCardPayment(
    supabaseId: string,
    idempotencyKey: string,
    payer: BillingPayer,
    input: BillingGraceCardInput
  ): Promise<BillingGracePaymentRecord>
  getPayment(supabaseId: string, paymentId: string): Promise<BillingGracePaymentRecord>
}
