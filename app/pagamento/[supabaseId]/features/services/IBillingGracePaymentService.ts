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
    cycle: string,
    keptUserIds: string[],
    teamSelection?: BillingGraceTeamSelection
  ): Promise<BillingGracePaymentRecord>
  createCardPayment(
    supabaseId: string,
    idempotencyKey: string,
    input: BillingGraceCardInput
  ): Promise<BillingGracePaymentRecord>
  getPayment(supabaseId: string, paymentId: string): Promise<BillingGracePaymentRecord>
}
