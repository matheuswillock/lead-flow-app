import { Output } from "@/lib/output"
import type { RenewalAddedUserInput } from "@/app/api/shared/billing/renewalQuote"
import type { BillingGraceTermsAcceptance, IBillingGracePaymentService } from "@/app/api/services/BillingGracePayment/IBillingGracePaymentService"
import type { IBillingGracePaymentUseCase } from "./IBillingGracePaymentUseCase"
import { sendRenewalAddedUserInvites } from "./sendRenewalAddedUserInvites"
import { PROCESSING_ERROR_MESSAGE } from "@/lib/errors/processing-error"
import { validateBillingPayer } from "@/lib/billing/billing-payer"
import type { BillingPayer } from "@/lib/billing/billing-payer"

export class BillingGracePaymentUseCase implements IBillingGracePaymentUseCase {
  constructor(private readonly service: IBillingGracePaymentService) {}

  async getQuote(supabaseId: string): Promise<Output> {
    try {
      return new Output(true, [], [], await this.service.getQuote(supabaseId))
    } catch (error) {
      return this.failure("getQuote", error)
    }
  }

  async createPixPayment(input: BillingGraceTermsAcceptance & {
    supabaseId: string
    idempotencyKey: string
    payer: BillingPayer
    cycle: string
    keptUserIds?: string[]
    keptTeamIds?: string[]
    addedTeamNames?: string[]
    addedUsers?: RenewalAddedUserInput[]
  }): Promise<Output> {
    try {
      if (!input.idempotencyKey.trim()) {
        return new Output(false, [], ["Idempotency key é obrigatória"], null)
      }
      if (!input.cycle.trim()) {
        return new Output(false, [], ["Escolha o prazo da renovação"], null)
      }
      const payerErrors = Object.values(validateBillingPayer(input.payer))
      if (payerErrors.length) return new Output(false, [], payerErrors, null)
      return new Output(true, ["Pagamento PIX iniciado"], [], await this.service.createPixPayment(input))
    } catch (error) {
      return this.failure("createPixPayment", error)
    }
  }

  async createCardPayment(input: BillingGraceTermsAcceptance & {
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
  }): Promise<Output> {
    try {
      if (!input.idempotencyKey.trim() || !input.cycle.trim() || !input.cardToken.startsWith("ctok_")) {
        return new Output(false, [], ["Dados do pagamento com cartão inválidos"], null)
      }
      if (!Number.isInteger(input.installments) || input.installments < 1 || input.installments > 12) {
        return new Output(false, [], ["Parcelamento inválido"], null)
      }
      const payerErrors = Object.values(validateBillingPayer(input.payer))
      if (payerErrors.length) return new Output(false, [], payerErrors, null)
      const payment = await this.service.createCardPayment(input)
      if (payment.status === "completed") {
        await sendRenewalAddedUserInvites(payment.id)
      }
      return new Output(true, ["Pagamento com cartão iniciado"], [], payment)
    } catch (error) {
      return this.failure("createCardPayment", error)
    }
  }

  async getPayment(input: { id: string; supabaseId: string }): Promise<Output> {
    try {
      return new Output(true, [], [], await this.service.getPayment(input))
    } catch (error) {
      return this.failure("getPayment", error)
    }
  }

  private failure(operation: string, error: unknown): Output {
    console.error(`[BillingGracePaymentUseCase][${operation}]`, {
      message: error instanceof Error ? error.message : "unknown",
    })
    // Detalhe técnico (ex.: erro do Prisma) fica só no log; o cliente recebe a mensagem genérica.
    return new Output(false, [], [PROCESSING_ERROR_MESSAGE], null)
  }
}
