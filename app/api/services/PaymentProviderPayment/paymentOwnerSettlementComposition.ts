import { backofficeAdhesionPaymentRepository } from "@/app/api/infra/data/repositories/backofficeAdhesionPayment/BackofficeAdhesionPaymentRepository"
import { billingGracePaymentRepository } from "@/app/api/infra/data/repositories/billingGracePayment/BillingGracePaymentRepository"
import { BackofficePaymentRepository } from "@/app/api/infra/data/repositories/backoffice/PaymentRepository/BackofficePaymentRepository"

const BACKOFFICE_PAYMENT_SETTLED_STATUSES = new Set(["RECEIVED", "CONFIRMED"])
import {
  PaymentOwnerSettlementService,
  type PaymentOwnerSettlement,
} from "./PaymentOwnerSettlementService"

/**
 * A adesão é carregada sob demanda (import dinâmico): o serviço de adesão puxa Supabase Admin,
 * e-mail e Asaas, que o webhook e o cron não precisam enquanto não houver pagamento a aplicar.
 */
export function createPaymentOwnerSettlement(): PaymentOwnerSettlement {
  return new PaymentOwnerSettlementService({
    adhesionPayments: backofficeAdhesionPaymentRepository,
    gracePayments: billingGracePaymentRepository,
    legacyAsaasCutover: {
      async cutOver(profileId, provider) {
        const { createLegacyAsaasRenewalCutover } = await import(
          "@/app/api/useCases/providerRenewal/legacyAsaasCutoverComposition"
        )
        await createLegacyAsaasRenewalCutover().cutOver(profileId, provider)
      },
    },
    revokedUsersNotifier: {
      async notify(notice) {
        // Import dinâmico: o e-mail só carrega quando há usuário revogado para avisar.
        const { renewalRevokedUsersNotifier } = await import(
          "@/app/api/useCases/billingGracePayment/renewalRevokedUsersComposition"
        )
        await renewalRevokedUsersNotifier.notify(notice)
      },
    },
    renewalNotifier: {
      async notifyPaid(payment) {
        const profile = await billingGracePaymentRepository.findAccountBuyer(payment.accountId)
        const { emitPurchaseConfirmedNotification } = await import(
          "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
        )
        await emitPurchaseConfirmedNotification({
          saleOrigin: "subscription_renewal",
          saleId: payment.id,
          paymentId: payment.providerExternalId,
          buyerName: profile?.fullName ?? profile?.email ?? "Cliente Corretor Studio",
          buyerEmail: profile?.email ?? "",
          buyerPhone: profile?.phone ?? null,
          planName: "Renovação de assinatura",
          amountCents: payment.amountCents,
          paymentMethod: payment.paidExternally ? "EXTERNAL" : "PIX",
          provider: payment.paidExternally ? "EXTERNAL" : payment.provider === "ABACATE_PAY" ? "ABACATE_PAY" : payment.provider === "ASAAS" ? "ASAAS" : "EXTERNAL",
          confirmedAt: payment.confirmedAt,
        })
      },
    },
    adhesions: {
      async markPaidFromProvider(adhesionId, input) {
        const { backofficeAdhesionService } = await import("../backofficeAdhesion/BackofficeAdhesionService")
        await backofficeAdhesionService.markPaidFromProvider(adhesionId, input)
      },
    },
    pendingActions: {
      async expectedAmountInCents(pendingActionId) {
        const { pendingActionRepository } = await import(
          "@/app/api/infra/data/repositories/pendingAction/PendingActionRepository"
        )
        const action = await pendingActionRepository.findApplicableById(pendingActionId)
        if (!action) return null
        const totalCharge = Number((action.payload as { totalCharge?: unknown } | null)?.totalCharge ?? 0)
        return Math.round(totalCharge * 100)
      },
      async applyById(pendingActionId) {
        const { pendingActionUseCase } = await import("@/app/api/useCases/pendingActions/PendingActionUseCase")
        return pendingActionUseCase.applyPendingActionById(pendingActionId)
      },
    },
    backofficePayments: createBackofficePaymentSettlement(new BackofficePaymentRepository()),
  })
}

function createBackofficePaymentSettlement(repository: BackofficePaymentRepository) {
  return {
    async expectedAmountInCents(paymentId: string) {
      const payment = await repository.findById(paymentId)
      return payment ? Math.round(Number(payment.amount) * 100) : null
    },
    async isSettled(paymentId: string) {
      const payment = await repository.findById(paymentId)
      return payment ? BACKOFFICE_PAYMENT_SETTLED_STATUSES.has(payment.status) : false
    },
    async markPaid(paymentId: string) {
      const updated = await repository.updateStatus(paymentId, "RECEIVED")
      const { emitPurchaseConfirmedNotification } = await import(
        "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
      )
      await emitPurchaseConfirmedNotification({
        saleOrigin: "standalone_charge",
        saleId: updated.id,
        paymentId: updated.asaasPaymentId ?? updated.id,
        buyerName: "Cliente Corretor Studio",
        buyerEmail: "",
        planName: updated.description?.trim() || "Cobrança avulsa",
        amountCents: Math.round(Number(updated.amount) * 100),
        paymentMethod: updated.billingType || "PIX",
        provider:
          updated.provider === "ABACATE_PAY"
            ? "ABACATE_PAY"
            : updated.provider === "ASAAS"
              ? "ASAAS"
              : "EXTERNAL",
        confirmedAt: new Date(),
      })
    },
  }
}
