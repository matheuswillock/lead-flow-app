import type { PlatformPurchase } from "@prisma/client"
import type { AsaasAccountId } from "@/lib/asaas"
import { Output } from "@/lib/output"
import { parsePlatformPurchaseExternalReference } from "@/lib/billing/platform-purchase-external-reference"
import {
  WHATSAPP_STUDIO_MONTHLY_PRICE,
  resolveCycleMonths,
  type AddonBillingCycle,
} from "@/lib/whatsapp-studio/addon-cycles"
import { addMonths } from "@/app/api/shared/billing/renewalQuote"
import { platformPurchaseRepository } from "@/app/api/infra/data/repositories/platformPurchase/PlatformPurchaseRepository"
import type { IPlatformPurchaseRepository } from "@/app/api/infra/data/repositories/platformPurchase/IPlatformPurchaseRepository"
import { teamFeatureAddonRepository } from "@/app/api/infra/data/repositories/teamFeatureAddon/TeamFeatureAddonRepository"
import type { ITeamFeatureAddonRepository } from "@/app/api/infra/data/repositories/teamFeatureAddon/ITeamFeatureAddonRepository"

export type ApplyFeatureAddonPaidPurchaseInput = {
  paymentId?: string | null
  externalReference?: string | null
  checkoutId?: string | null
  account?: AsaasAccountId
}

export type ApplyFeatureAddonPaidPurchaseResult = {
  handled: boolean
  applied: boolean
  alreadyApplied: boolean
  teamId?: string
  featureSlug?: string
  billingCycle?: string
  periodEnd?: Date
}

type FeatureAddonMetadata = {
  teamId?: unknown
  featureSlug?: unknown
  billingCycle?: unknown
  selectedMonths?: unknown
  monthlyPrice?: unknown
}

function readAddonMetadata(metadata: unknown): {
  teamId: string | null
  featureSlug: string | null
  billingCycle: AddonBillingCycle | null
  selectedMonths: number | null
  monthlyPrice: number | null
} {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return { teamId: null, featureSlug: null, billingCycle: null, selectedMonths: null, monthlyPrice: null }
  }
  const raw = metadata as FeatureAddonMetadata
  const teamId = typeof raw.teamId === "string" && raw.teamId.trim() ? raw.teamId.trim() : null
  const featureSlug =
    typeof raw.featureSlug === "string" && raw.featureSlug.trim() ? raw.featureSlug.trim() : null
  const cycleRaw = typeof raw.billingCycle === "string" ? raw.billingCycle.trim() : null
  const billingCycle =
    cycleRaw === "monthly" ||
    cycleRaw === "quarterly" ||
    cycleRaw === "semiannual" ||
    cycleRaw === "annual"
      ? cycleRaw
      : null
  const selectedMonths =
    typeof raw.selectedMonths === "number" &&
    Number.isFinite(raw.selectedMonths) &&
    raw.selectedMonths >= 1
      ? Math.trunc(raw.selectedMonths)
      : null
  const monthlyPrice =
    typeof raw.monthlyPrice === "number" && Number.isFinite(raw.monthlyPrice) && raw.monthlyPrice > 0
      ? raw.monthlyPrice
      : null
  return { teamId, featureSlug, billingCycle, selectedMonths, monthlyPrice }
}

/**
 * Ativa ou estende `TeamFeatureAddon` após liquidação de `PlatformPurchase` (`purchaseType=feature_addon`).
 * Idempotente via `platformPurchaseId` único em `team_feature_addons`.
 */
export class ApplyFeatureAddonPaidPurchaseUseCase {
  constructor(
    private readonly purchaseRepository: IPlatformPurchaseRepository = platformPurchaseRepository,
    private readonly addonRepository: ITeamFeatureAddonRepository = teamFeatureAddonRepository
  ) {}

  async execute(input: ApplyFeatureAddonPaidPurchaseInput): Promise<Output> {
    const result = await this.apply(input)
    return new Output(
      true,
      result.applied
        ? ["Add-on ativado com sucesso"]
        : result.alreadyApplied
          ? ["Add-on já ativado para este pagamento"]
          : result.handled
            ? ["Compra de add-on reconhecida sem aplicação"]
            : [],
      [],
      result
    )
  }

  async apply(
    input: ApplyFeatureAddonPaidPurchaseInput
  ): Promise<ApplyFeatureAddonPaidPurchaseResult> {
    let purchase: PlatformPurchase | null = null

    if (input.checkoutId?.trim()) {
      purchase = await this.purchaseRepository.findById(input.checkoutId.trim())
    }

    if (!purchase && input.externalReference?.trim()) {
      const purchaseId = parsePlatformPurchaseExternalReference(input.externalReference)
      if (purchaseId) {
        purchase = await this.purchaseRepository.findById(purchaseId)
      }
      if (!purchase) {
        purchase = await this.purchaseRepository.findByExternalReference(
          input.externalReference.trim()
        )
      }
    }

    if (!purchase && input.paymentId?.trim()) {
      purchase = await this.purchaseRepository.findByAsaasPaymentId(
        input.paymentId.trim(),
        input.account ?? "primary"
      )
    }

    if (!purchase || purchase.purchaseType !== "feature_addon") {
      return { handled: false, applied: false, alreadyApplied: false }
    }

    const meta = readAddonMetadata(purchase.metadata)
    const teamId = purchase.teamId?.trim() || meta.teamId
    const featureSlug = meta.featureSlug || purchase.productSlug || "whatsapp"
    const billingCycle: AddonBillingCycle = meta.billingCycle ?? "monthly"
    const monthlyPrice = meta.monthlyPrice ?? WHATSAPP_STUDIO_MONTHLY_PRICE

    if (!teamId) {
      console.warn("[ApplyFeatureAddonPaidPurchaseUseCase] compra sem teamId resolvível", {
        purchaseId: purchase.id,
        productSlug: purchase.productSlug,
      })
      return { handled: true, applied: false, alreadyApplied: false }
    }

    const alreadyLinked = await this.addonRepository.findByPlatformPurchaseId(purchase.id)
    if (alreadyLinked) {
      return {
        handled: true,
        applied: false,
        alreadyApplied: true,
        teamId: alreadyLinked.teamId,
        featureSlug: alreadyLinked.featureSlug,
        billingCycle: alreadyLinked.billingCycle,
        periodEnd: alreadyLinked.currentPeriodEnd,
      }
    }

    const now = purchase.paidAt ?? new Date()
    const existing = await this.addonRepository.findByTeamAndFeature(teamId, featureSlug)
    const baseStart =
      existing && existing.status === "active" && existing.currentPeriodEnd > now
        ? existing.currentPeriodEnd
        : now
    const monthsToAdd = meta.selectedMonths ?? purchase.quantity ?? resolveCycleMonths(billingCycle)
    const periodEnd = addMonths(baseStart, Math.max(1, monthsToAdd))

    const saved = await this.addonRepository.upsertActiveAddon({
      teamId,
      masterProfileId: purchase.profileId,
      featureSlug,
      productSlug: purchase.productSlug || featureSlug,
      billingCycle,
      monthlyPrice,
      currentPeriodStart: existing && existing.status === "active" && existing.currentPeriodEnd > now
        ? existing.currentPeriodStart
        : now,
      currentPeriodEnd: periodEnd,
      platformPurchaseId: purchase.id,
      status: "active",
    })

    if (!purchase.appliedAt) {
      await this.purchaseRepository.update(purchase.id, { appliedAt: new Date() })
    }

    return {
      handled: true,
      applied: true,
      alreadyApplied: false,
      teamId: saved.teamId,
      featureSlug: saved.featureSlug,
      billingCycle: saved.billingCycle,
      periodEnd: saved.currentPeriodEnd,
    }
  }
}

export const applyFeatureAddonPaidPurchaseUseCase = new ApplyFeatureAddonPaidPurchaseUseCase()
