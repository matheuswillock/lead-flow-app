import { randomUUID } from "node:crypto"
import { Output } from "@/lib/output"
import type { PlatformPurchase, PlatformPurchaseType, Prisma } from "@prisma/client"
import {
  readExternalPaymentRecord,
  withExternalPayment,
  type ExternalPaymentRecord,
} from "@/lib/billing/external-payment"
import type { IPlatformPurchaseRepository } from "@/app/api/infra/data/repositories/platformPurchase/IPlatformPurchaseRepository"
import { platformPurchaseRepository } from "@/app/api/infra/data/repositories/platformPurchase/PlatformPurchaseRepository"
import {
  buildPlatformPurchaseExternalReference,
  parsePlatformPurchaseExternalReference,
} from "@/lib/billing/platform-purchase-external-reference"
import { getFullUrl } from "@/lib/utils/app-url"
import type { AsaasAccountId } from "@/lib/asaas"
import {
  PaymentMethodUnavailableError,
  assertBillingTypeAllowed,
  resolveCardAvailability,
} from "@/lib/payment-methods/availability"
import { markedUnavailableOutput } from "@/lib/payment-methods/route-guard"
import { readCardCheckoutProvider } from "@/lib/payment-methods/availability"

export type CreatePlatformCheckoutInput = {
  productSlug: string
  purchaseType: PlatformPurchaseType
  profileId: string
  teamId?: string | null
  billingType: "PIX" | "CREDIT_CARD"
  amount: number
  quantity?: number | null
  description?: string | null
  metadata?: Record<string, unknown>
  asaasCustomerId?: string | null
}

export type PlatformCheckoutDetails = {
  checkoutId: string
  purchaseId: string
  productSlug: string
  purchaseType: PlatformPurchaseType
  status: PlatformPurchase["status"]
  billingType: string | null
  amount: number
  quantity: number | null
  description: string | null
  externalReference: string
  asaasPaymentId: string | null
  checkoutUrl: string
  teamId: string | null
  profileId: string
  metadata: unknown
}

const VALID_PURCHASE_TYPES: PlatformPurchaseType[] = [
  "email_credits",
  "feature_addon",
  "radar_self_service",
  "radar_managed",
  "subscription_capacity",
]

function buildPublicCheckoutUrl(purchaseId: string): string {
  const path = `/addon-checkout/${purchaseId}`
  try {
    return getFullUrl(path)
  } catch {
    return path
  }
}

function toDetails(purchase: PlatformPurchase): PlatformCheckoutDetails {
  return {
    checkoutId: purchase.id,
    purchaseId: purchase.id,
    productSlug: purchase.productSlug,
    purchaseType: purchase.purchaseType,
    status: purchase.status,
    billingType: purchase.billingType,
    amount: Number(purchase.amount),
    quantity: purchase.quantity,
    description: purchase.description,
    externalReference: purchase.externalReference,
    asaasPaymentId: purchase.asaasPaymentId,
    checkoutUrl: buildPublicCheckoutUrl(purchase.id),
    teamId: purchase.teamId,
    profileId: purchase.profileId,
    metadata: purchase.metadata,
  }
}

export type PlatformCheckoutOwnerDetails = Omit<
  PlatformCheckoutDetails,
  "profileId" | "asaasPaymentId" | "externalReference" | "metadata"
> & { metadata: { teamName?: string } }

function toOwnerDetails(purchase: PlatformPurchase): PlatformCheckoutOwnerDetails {
  const { profileId, asaasPaymentId, externalReference, metadata, ...rest } = toDetails(purchase)
  void profileId
  void asaasPaymentId
  void externalReference
  const teamName = (metadata as { teamName?: unknown } | null)?.teamName
  return { ...rest, metadata: typeof teamName === "string" ? { teamName } : {} }
}

export class PlatformCheckoutUseCase {
  constructor(private readonly purchaseRepo: IPlatformPurchaseRepository) {}

  async createCheckout(input: CreatePlatformCheckoutInput): Promise<Output> {
    try {
      if (!input.profileId?.trim()) {
        return new Output(false, [], ["profileId é obrigatório"], null)
      }
      if (!input.productSlug?.trim()) {
        return new Output(false, [], ["productSlug é obrigatório"], null)
      }
      if (!VALID_PURCHASE_TYPES.includes(input.purchaseType)) {
        return new Output(false, [], ["purchaseType inválido"], null)
      }
      if (!Number.isFinite(input.amount) || input.amount <= 0) {
        return new Output(false, [], ["amount deve ser maior que zero"], null)
      }
      if (input.billingType !== "PIX" && input.billingType !== "CREDIT_CARD") {
        return new Output(false, [], ["billingType inválido"], null)
      }
      await assertBillingTypeAllowed(input.billingType)

      const purchaseId = randomUUID()
      const externalReference = buildPlatformPurchaseExternalReference(purchaseId)

      const created = await this.purchaseRepo.create({
        id: purchaseId,
        profileId: input.profileId,
        teamId: input.teamId ?? null,
        productSlug: input.productSlug.trim(),
        purchaseType: input.purchaseType,
        status: "pending",
        billingType: input.billingType,
        amount: input.amount,
        quantity: input.quantity ?? null,
        description: input.description ?? null,
        metadata: (input.metadata ?? undefined) as never,
        asaasCustomerId: input.asaasCustomerId ?? null,
        externalReference,
      })

      return new Output(true, ["Checkout criado com sucesso"], [], toDetails(created))
    } catch (error) {
      if (error instanceof PaymentMethodUnavailableError) return markedUnavailableOutput(error)
      console.error("[PlatformCheckoutUseCase][createCheckout]", error)
      return new Output(false, [], ["Erro ao criar checkout genérico"], null)
    }
  }

  async getCheckoutDetails(checkoutId: string): Promise<Output> {
    try {
      if (!checkoutId?.trim()) {
        return new Output(false, [], ["checkoutId é obrigatório"], null)
      }

      const purchase = await this.purchaseRepo.findById(checkoutId)
      if (!purchase) {
        return new Output(false, [], ["Checkout não encontrado"], null)
      }

      const availability = await resolveCardAvailability()
      return new Output(true, [], [], {
        ...toDetails(purchase),
        availableBillingTypes: availability.availableBillingTypes,
        cardCheckout: availability.card ? await readCardCheckoutProvider() : null,
      })
    } catch (error) {
      console.error("[PlatformCheckoutUseCase][getCheckoutDetails]", error)
      return new Output(false, [], ["Erro ao carregar checkout"], null)
    }
  }

  // Leitura exposta ao navegador: só o dono enxerga a compra, e o payload
  // omite identificadores internos (profileId, asaasPaymentId, externalReference).
  async getCheckoutDetailsForOwner(checkoutId: string, ownerProfileId: string): Promise<Output> {
    try {
      const purchase = checkoutId?.trim() ? await this.purchaseRepo.findById(checkoutId) : null
      if (!purchase || purchase.profileId !== ownerProfileId) {
        return new Output(false, [], ["Checkout não encontrado"], null)
      }
      return new Output(true, [], [], toOwnerDetails(purchase))
    } catch (error) {
      console.error("[PlatformCheckoutUseCase][getCheckoutDetailsForOwner]", error)
      return new Output(false, [], ["Erro ao carregar checkout"], null)
    }
  }

  async updateAddonMonthsForOwner(
    checkoutId: string,
    ownerProfileId: string,
    months: number,
  ): Promise<Output> {
    try {
      const purchase = checkoutId?.trim() ? await this.purchaseRepo.findById(checkoutId) : null
      if (!purchase || purchase.profileId !== ownerProfileId) {
        return new Output(false, [], ["Checkout não encontrado"], null)
      }
      if (purchase.status !== "pending") {
        return new Output(false, [], ["Não é possível alterar a duração após o pagamento"], null)
      }
      if (purchase.purchaseType !== "feature_addon") {
        return new Output(false, [], ["Ajuste de duração disponível apenas para add-ons"], null)
      }

      const rawMeta =
        purchase.metadata && typeof purchase.metadata === "object" && !Array.isArray(purchase.metadata)
          ? (purchase.metadata as Record<string, unknown>)
          : {}
      const {
        WHATSAPP_STUDIO_MONTHLY_PRICE,
        resolveAddonCycleForMonths,
        resolveAddonDurationLabel,
        resolveCycleMonths,
      } = await import("@/lib/whatsapp-studio/addon-cycles")
      const { normalizeRenewalCycle } = await import("@/lib/payment-provider/renewal-cycle")

      const maxMonths =
        typeof rawMeta.maxMonths === "number" && Number.isFinite(rawMeta.maxMonths) && rawMeta.maxMonths >= 1
          ? Math.trunc(rawMeta.maxMonths)
          : resolveCycleMonths(
              normalizeRenewalCycle(
                typeof rawMeta.currentSubscriptionCycle === "string"
                  ? rawMeta.currentSubscriptionCycle
                  : null,
              ) ?? "monthly",
            )
      const safeMonths = Math.trunc(months)
      if (!Number.isFinite(safeMonths) || safeMonths < 1 || safeMonths > maxMonths) {
        return new Output(
          false,
          [],
          [`Escolha entre 1 e ${maxMonths} ${maxMonths === 1 ? "mês" : "meses"} (limite do seu ciclo atual)`],
          null,
        )
      }

      const monthlyPrice =
        typeof rawMeta.monthlyPrice === "number" &&
        Number.isFinite(rawMeta.monthlyPrice) &&
        rawMeta.monthlyPrice > 0
          ? rawMeta.monthlyPrice
          : WHATSAPP_STUDIO_MONTHLY_PRICE
      const nextAmount = Math.round(monthlyPrice * safeMonths * 100) / 100
      const productName =
        typeof rawMeta.productName === "string" && rawMeta.productName.trim()
          ? rawMeta.productName.trim()
          : "WhatsApp Studio"
      const durationLabel = resolveAddonDurationLabel(safeMonths)

      const updated = await this.purchaseRepo.update(purchase.id, {
        amount: nextAmount,
        quantity: safeMonths,
        description: `Add-on ${productName} — ${durationLabel}`,
        metadata: {
          ...rawMeta,
          selectedMonths: safeMonths,
          billingCycle: resolveAddonCycleForMonths(safeMonths),
        } as Prisma.InputJsonValue,
      })

      return new Output(true, ["Duração atualizada"], [], toOwnerDetails(updated))
    } catch (error) {
      console.error("[PlatformCheckoutUseCase][updateAddonMonthsForOwner]", error)
      return new Output(false, [], ["Erro ao atualizar duração do adicional"], null)
    }
  }

  // Baixa externa feita pelo backoffice: grava `metadata.externalPayment` e aplica a compra como
  // paga (e os créditos de e-mail, como o webhook faz). Com `asaasPaymentId`, a cobrança já foi
  // cancelada lá; sem ele, a compra nunca teve cobrança nesse provedor.
  async applyExternalPayment(input: {
    purchaseId: string
    asaasPaymentId: string | null
    account?: AsaasAccountId
    externalPayment: ExternalPaymentRecord
  }): Promise<Output> {
    const account = input.account ?? "primary"
    try {
      const purchase = await this.purchaseRepo.findById(input.purchaseId)
      if (!purchase) return new Output(false, [], ["Compra não encontrada"], null)

      // Retentativa: a compra de créditos já foi marcada paga com a baixa externa gravada, mas a
      // concessão dos créditos falhou. Só reaplica os créditos (idempotente); qualquer outra
      // compra paga continua recusada.
      const retryCreditsOnly =
        purchase.status === "paid" &&
        purchase.purchaseType === "email_credits" &&
        readExternalPaymentRecord((purchase.metadata as { externalPayment?: unknown } | null)?.externalPayment) !== null

      if (purchase.status === "paid" && !retryCreditsOnly) {
        return new Output(false, [], ["Esta fatura já foi paga ou aplicada"], null)
      }
      if (!retryCreditsOnly && purchase.status !== "pending" && purchase.status !== "awaiting_payment") {
        return new Output(
          false,
          [],
          ["Apenas faturas pendentes podem ser marcadas como pagas externamente"],
          null
        )
      }

      let applied: Output | null = null
      if (!retryCreditsOnly) {
        await this.purchaseRepo.update(purchase.id, {
          metadata: withExternalPayment(purchase.metadata, input.externalPayment) as Prisma.InputJsonValue,
        })
        applied = input.asaasPaymentId
          ? await this.applyPaidPurchase({
              externalReference: purchase.externalReference,
              asaasPaymentId: input.asaasPaymentId,
              account,
            })
          : await this.markPaidWithoutCharge(purchase.id, input.externalPayment)
        if (!applied.isValid) return applied
      }

      if (purchase.purchaseType === "email_credits") {
        const { applyEmailCreditsPaidPurchaseUseCase } = await import(
          "@/app/api/useCases/email/ApplyEmailCreditsPaidPurchaseUseCase"
        )
        const credits = await applyEmailCreditsPaidPurchaseUseCase.apply({
          paymentId: input.asaasPaymentId ?? `external-payment-${purchase.id}`,
          externalReference: purchase.externalReference,
          checkoutId: purchase.id,
          productSlug: purchase.productSlug,
          account,
        })
        if (!credits.applied && !credits.alreadyApplied) {
          return new Output(
            false,
            [],
            ["Compra marcada como paga, mas os créditos de e-mail não foram aplicados"],
            null
          )
        }
      }

      if (purchase.purchaseType === "feature_addon" && purchase.teamId) {
        const { applyFeatureAddonPaidPurchaseUseCase } = await import(
          "@/app/api/useCases/whatsappStudio/ApplyFeatureAddonPaidPurchaseUseCase"
        )
        const addon = await applyFeatureAddonPaidPurchaseUseCase.apply({
          paymentId: input.asaasPaymentId,
          externalReference: purchase.externalReference,
          checkoutId: purchase.id,
          account: input.account,
        })
        if (!addon.applied && !addon.alreadyApplied) {
          return new Output(
            false,
            [],
            ["Compra marcada como paga, mas o add-on não foi ativado"],
            null
          )
        }
      }

      return new Output(true, ["Compra aplicada com sucesso"], [], applied?.result ?? null)
    } catch (error) {
      console.error("[PlatformCheckoutUseCase][applyExternalPayment]", error)
      return new Output(false, [], ["Erro ao aplicar a baixa externa da compra"], null)
    }
  }

  private async markPaidWithoutCharge(
    purchaseId: string,
    externalPayment: ExternalPaymentRecord
  ): Promise<Output> {
    const marked = await this.purchaseRepo.markPaidOnceForProvider({
      id: purchaseId,
      provider: "EXTERNAL",
      externalId: externalPayment.reference,
      paidAt: new Date(externalPayment.paidAt),
    })
    return marked
      ? new Output(true, ["Compra aplicada com sucesso"], [], toDetails(marked))
      : new Output(false, [], ["Esta fatura já foi paga ou aplicada"], null)
  }

  // account: E4 (C33 "5º ponto") — o mesmo asaasPaymentId pode existir nas
  // duas contas Asaas; sem o filtro, uma colisão aplicaria a compra errada.
  async applyPaidPurchase(input: {
    externalReference?: string | null
    asaasPaymentId: string
    account: AsaasAccountId
  }): Promise<Output> {
    try {
      if (!input.asaasPaymentId?.trim()) {
        return new Output(false, [], ["asaasPaymentId é obrigatório"], null)
      }

      const byPayment = await this.purchaseRepo.findByAsaasPaymentId(
        input.asaasPaymentId,
        input.account
      )
      if (byPayment?.status === "paid") {
        return new Output(true, ["Compra já aplicada"], [], toDetails(byPayment))
      }

      const purchaseId =
        byPayment?.id ?? parsePlatformPurchaseExternalReference(input.externalReference)
      if (!purchaseId) {
        return new Output(false, [], ["Compra não encontrada para externalReference"], null)
      }

      const existing = byPayment ?? (await this.purchaseRepo.findById(purchaseId))
      if (!existing) {
        return new Output(false, [], ["Compra não encontrada"], null)
      }

      if (existing.status === "paid") {
        return new Output(true, ["Compra já aplicada"], [], toDetails(existing))
      }

      const marked = await this.purchaseRepo.markPaidOnce({
        id: existing.id,
        asaasPaymentId: input.asaasPaymentId,
        account: input.account,
      })

      if (!marked) {
        const current = await this.purchaseRepo.findById(existing.id)
        if (current?.status === "paid") {
          return new Output(true, ["Compra já aplicada"], [], toDetails(current))
        }
        return new Output(false, [], ["Não foi possível marcar a compra como paga"], null)
      }

      // Entitlement específico (ex.: créditos de e-mail) fica no Ticket 4.
      return new Output(true, ["Compra aplicada com sucesso"], [], toDetails(marked))
    } catch (error) {
      console.error("[PlatformCheckoutUseCase][applyPaidPurchase]", error)
      return new Output(false, [], ["Erro ao aplicar compra paga"], null)
    }
  }
}

export const platformCheckoutUseCase = new PlatformCheckoutUseCase(platformPurchaseRepository)
