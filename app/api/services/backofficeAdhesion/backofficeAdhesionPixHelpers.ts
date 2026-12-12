import type { BackofficeAdhesionPayment, BackofficeAdhesionStatus } from "@prisma/client"
import { hasPendingLedgerCharge } from "@/lib/backoffice-adhesions/installment-ledger"
import type { AdhesionPixCheckoutMode, BackofficeAdhesionPaymentDTO } from "./IBackofficeAdhesionService"

export type PixPaymentInstructions = {
  brCode: string
  brCodeBase64: string
  expiresAt: string
}

/**
 * Adesão com parcela do ledger ainda pendente segue pelo checkout legado do ledger. As demais
 * (sem ledger, ou com tudo pago por fora) são cobradas pelo provider que o roteador seleciona.
 */
export function resolvePixCheckoutMode(adhesion: { installmentLedger: unknown }): AdhesionPixCheckoutMode {
  return hasPendingLedgerCharge(adhesion.installmentLedger) ? "ledger" : "provider"
}

export function parsePixPaymentInstructions(value: unknown): PixPaymentInstructions | null {
  if (!value || typeof value !== "object") return null
  const candidate = value as Record<string, unknown>
  if (
    typeof candidate.brCode !== "string" ||
    typeof candidate.brCodeBase64 !== "string" ||
    typeof candidate.expiresAt !== "string"
  ) {
    return null
  }
  return {
    brCode: candidate.brCode,
    brCodeBase64: candidate.brCodeBase64,
    expiresAt: candidate.expiresAt,
  }
}

/** Linha de cartão: guarda `{ method: "CARD" }` nas instruções (o PIX guarda o QR). */
export function isCardProviderPayment(payment: Pick<BackofficeAdhesionPayment, "paymentInstructions">): boolean {
  const instructions = payment.paymentInstructions as { method?: unknown } | null
  return instructions?.method === "CARD"
}

export function toAdhesionPixView(
  adhesion: { id: string; status: BackofficeAdhesionStatus },
  payment: BackofficeAdhesionPayment
): BackofficeAdhesionPaymentDTO {
  if (isCardProviderPayment(payment)) {
    return {
      adhesionId: adhesion.id,
      paymentId: payment.providerExternalId,
      provider: payment.provider,
      status: adhesion.status,
      billingType: "CREDIT_CARD",
      amount: payment.amountCents / 100,
      invoiceUrl: null,
      bankSlipUrl: null,
    }
  }
  const instructions = parsePixPaymentInstructions(payment.paymentInstructions)
  return {
    adhesionId: adhesion.id,
    paymentId: payment.providerExternalId,
    provider: payment.provider,
    status: adhesion.status,
    billingType: "PIX",
    amount: payment.amountCents / 100,
    invoiceUrl: null,
    bankSlipUrl: null,
    ...(instructions
      ? {
          pix: {
            encodedImage: instructions.brCodeBase64,
            payload: instructions.brCode,
            expirationDate: instructions.expiresAt,
          },
        }
      : {}),
  }
}
