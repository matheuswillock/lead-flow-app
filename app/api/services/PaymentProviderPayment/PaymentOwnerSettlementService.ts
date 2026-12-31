import type { IBackofficeAdhesionPaymentRepository } from "@/app/api/infra/data/repositories/backofficeAdhesionPayment/IBackofficeAdhesionPaymentRepository"
import type {
  IBillingGracePaymentRepository,
  RevokedLeadRelease,
} from "@/app/api/infra/data/repositories/billingGracePayment/IBillingGracePaymentRepository"
import type { BackofficeAdhesionProviderPaymentInput } from "../backofficeAdhesion/IBackofficeAdhesionService"
import { PAYMENT_PROVIDER_OWNER_TYPES } from "@/lib/payment-provider/owner-types"
import type { Output } from "@/lib/output"
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context"

export type OwnerSettlementInput = {
  readonly ownerType: string
  readonly ownerId: string
  readonly externalId: string
  /** Valor confirmado pelo provider (webhook/consulta), em centavos; null = não informado. */
  readonly amountInCents: number | null
  readonly paidAt: Date
  /** Quem confirmou e de onde: webhook/cron sem usuário (actorProfileId null) ou o usuário que confirmou na tela. */
  readonly audit: LeadAuditContext
}

export type OwnerSettlementResult = "settled" | "unsupported"

/** Aplica o efeito de domínio de um pagamento confirmado pelo provider. Idempotente. */
export interface PaymentOwnerSettlement {
  settleConfirmed(input: OwnerSettlementInput): Promise<OwnerSettlementResult>
}

export type PaymentOwnerSettlementDependencies = {
  readonly adhesionPayments: Pick<IBackofficeAdhesionPaymentRepository, "findById">
  readonly adhesions: {
    markPaidFromProvider(adhesionId: string, input: BackofficeAdhesionProviderPaymentInput): Promise<void>
  }
  readonly gracePayments: Pick<
    IBillingGracePaymentRepository,
    "findById" | "markConfirmed" | "completeAndRestoreAccess"
  >
  /**
   * Passa a conta legada do Asaas para o roteador depois da renovação paga. Opcional: sem ele a
   * regularização só renova. Idempotente (conta que já saiu do Asaas não faz nada).
   */
  readonly legacyAsaasCutover?: {
    cutOver(profileId: string, provider: string): Promise<void>
  }
  /** Avisa usuários revogados na renovação e master/gestores dos leads soltos. Opcional e nunca bloqueia a liquidação. */
  readonly revokedUsersNotifier?: {
    notify(notice: { revokedProfileIds: string[]; releasedLeads: RevokedLeadRelease[] }): Promise<void>
  }
  /** Avisa a central de notificações de vendas quando a regularização/renovação é paga. Opcional e nunca bloqueia a liquidação. */
  readonly renewalNotifier?: {
    notifyPaid(payment: {
      readonly id: string
      readonly accountId: string
      readonly providerExternalId: string
      readonly amountCents: number
      readonly provider: string
      readonly confirmedAt: Date
      /** Paga fora da plataforma (baixa do backoffice), e não pelo provedor. */
      readonly paidExternally: boolean
    }): Promise<void>
  }
  readonly pendingActions: {
    /** Valor em centavos cobrado para a ação; null quando a ação não existe. */
    expectedAmountInCents(pendingActionId: string): Promise<number | null>
    applyById(pendingActionId: string): Promise<Output>
  }
  readonly backofficePayments: {
    /** Valor em centavos da cobrança avulsa; null quando ela não existe. */
    expectedAmountInCents(paymentId: string): Promise<number | null>
    isSettled(paymentId: string): Promise<boolean>
    markPaid(paymentId: string): Promise<void>
  }
}

export const SETTLED_OWNER_TYPES: ReadonlySet<string> = new Set([
  PAYMENT_PROVIDER_OWNER_TYPES.BACKOFFICE_ADHESION,
  PAYMENT_PROVIDER_OWNER_TYPES.BILLING_GRACE_PAYMENT,
  PAYMENT_PROVIDER_OWNER_TYPES.PENDING_ACTION_ADDON,
  PAYMENT_PROVIDER_OWNER_TYPES.BACKOFFICE_PAYMENT,
])

export class PaymentOwnerSettlementService implements PaymentOwnerSettlement {
  constructor(private readonly dependencies: PaymentOwnerSettlementDependencies) {}

  async settleConfirmed(input: OwnerSettlementInput): Promise<OwnerSettlementResult> {
    if (input.ownerType === PAYMENT_PROVIDER_OWNER_TYPES.BACKOFFICE_ADHESION) {
      await this.settleAdhesion(input)
      return "settled"
    }
    if (input.ownerType === PAYMENT_PROVIDER_OWNER_TYPES.BILLING_GRACE_PAYMENT) {
      await this.settleGracePayment(input)
      return "settled"
    }
    if (input.ownerType === PAYMENT_PROVIDER_OWNER_TYPES.PENDING_ACTION_ADDON) {
      await this.settleAddOn(input)
      return "settled"
    }
    if (input.ownerType === PAYMENT_PROVIDER_OWNER_TYPES.BACKOFFICE_PAYMENT) {
      await this.settleBackofficePayment(input)
      return "settled"
    }
    return "unsupported"
  }

  private async settleAddOn(input: OwnerSettlementInput): Promise<void> {
    const { pendingActions } = this.dependencies
    if (input.amountInCents === null) {
      throw new Error("Pagamento de add-on sem valor informado pelo provider")
    }
    const expected = await pendingActions.expectedAmountInCents(input.ownerId)
    if (expected === null) throw new Error("Ação pendente não encontrada")
    if (expected !== input.amountInCents) {
      throw new Error("Valor pago não confere com a cobrança do add-on")
    }
    const applied = await pendingActions.applyById(input.ownerId)
    if (!applied.isValid) {
      throw new Error(applied.errorMessages.join("; ") || "Ação pendente não aplicada")
    }
  }

  private async settleBackofficePayment(input: OwnerSettlementInput): Promise<void> {
    const { backofficePayments } = this.dependencies
    const expected = await backofficePayments.expectedAmountInCents(input.ownerId)
    if (expected === null) throw new Error("Cobrança avulsa não encontrada")
    if (input.amountInCents === null) {
      throw new Error("Pagamento de cobrança avulsa sem valor informado pelo provider")
    }
    if (input.amountInCents !== expected) {
      throw new Error("Valor pago não confere com a cobrança avulsa")
    }
    if (await backofficePayments.isSettled(input.ownerId)) return
    await backofficePayments.markPaid(input.ownerId)
  }

  private async settleAdhesion(input: OwnerSettlementInput): Promise<void> {
    const payment = await this.dependencies.adhesionPayments.findById(input.ownerId)
    if (!payment) throw new Error("Pagamento da adesão não encontrado")
    await this.dependencies.adhesions.markPaidFromProvider(payment.adhesionId, {
      paidAt: input.paidAt,
      providerPaymentId: input.externalId,
      adhesionPaymentId: payment.id,
      amountInCents: input.amountInCents,
    })
  }

  private async settleGracePayment(input: OwnerSettlementInput): Promise<void> {
    const { gracePayments } = this.dependencies
    const current = await gracePayments.findById(input.ownerId)
    if (current?.status === "completed") {
      // Reentrega do evento: a renovação já foi aplicada, mas o corte do Asaas pode ter falhado antes.
      await this.dependencies.legacyAsaasCutover?.cutOver(current.accountId, current.provider)
      return
    }
    const payment = await gracePayments.markConfirmed({
      id: input.ownerId,
      providerExternalId: input.externalId,
      confirmedAt: input.paidAt,
    })
    if (!payment) throw new Error("Regularização não encontrada ou já processada")
    const completed = await gracePayments.completeAndRestoreAccess(payment.id, input.audit)
    // Falha do corte propaga: o evento é reentregue e o ramo acima tenta de novo.
    await this.dependencies.legacyAsaasCutover?.cutOver(payment.accountId, (completed ?? payment).provider)
    // A venda já foi liquidada: falha no aviso não pode derrubar o webhook (a reentrega cairia no ramo "completed").
    try {
      await this.dependencies.renewalNotifier?.notifyPaid({
        id: payment.id,
        accountId: payment.accountId,
        providerExternalId: input.externalId,
        amountCents: payment.amountCents,
        provider: payment.provider,
        confirmedAt: input.paidAt,
        paidExternally: Boolean(payment.externalPayment),
      })
    } catch (error) {
      console.error("[PaymentOwnerSettlementService][renewalNotifier]", { paymentId: payment.id, error })
    }
    // Só na conclusão que aplicou a renovação: a reentrega do webhook (já "completed") não reenvia avisos.
    if (completed) {
      try {
        await this.dependencies.revokedUsersNotifier?.notify({
          revokedProfileIds: completed.revokedProfileIds,
          releasedLeads: completed.releasedLeads,
        })
      } catch (error) {
        console.error("[PaymentOwnerSettlementService][revokedUsersNotifier]", { paymentId: payment.id, error })
      }
    }
  }
}
