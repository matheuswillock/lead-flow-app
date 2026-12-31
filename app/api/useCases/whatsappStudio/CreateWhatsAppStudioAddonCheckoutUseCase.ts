import { Output } from "@/lib/output"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"
import { platformCheckoutUseCase } from "@/app/api/useCases/platformCheckout/PlatformCheckoutUseCase"
import { FEATURE_PRODUCT_SLUG_MAP } from "@/lib/features/feature-product-slug-map"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import type { SelfCheckoutCycle } from "@/lib/self-checkout/contracts"
import { canManageWhatsAppConnection } from "@/lib/whatsapp-studio/access"
import {
  WHATSAPP_STUDIO_MONTHLY_PRICE,
  calculateRemainingFullMonths,
  isAddonCycleAllowedForSubscription,
  resolveAddonCycleForMonths,
  resolveAddonDurationLabel,
  resolveCycleMonths,
} from "@/lib/whatsapp-studio/addon-cycles"

export type CreateWhatsAppAddonCheckoutInput = {
  access: TeamAccess
  billingType?: "PIX" | "CREDIT_CARD"
  billingCycle?: SelfCheckoutCycle
  months?: number
}

export class CreateWhatsAppStudioAddonCheckoutUseCase {
  constructor(
    private readonly repository: Pick<
      IWhatsAppStudioRepository,
      "findActiveWhatsAppAddonProduct"
    > &
      Partial<
        Pick<
          IWhatsAppStudioRepository,
          "findMasterSubscriptionCycle" | "findMasterSubscriptionWindow"
        >
      > = whatsAppStudioRepository,
    private readonly hasTeamAddonAccess: (teamId: string) => Promise<boolean> = (teamId) =>
      new FeatureAccessService(new FeatureAccessRepository()).hasTeamFeatureAccess({
        teamId,
        featureSlug: FEATURE_SLUGS.WHATSAPP,
      }),
    private readonly createPlatformCheckout: typeof platformCheckoutUseCase.createCheckout = (
      input,
    ) => platformCheckoutUseCase.createCheckout(input),
  ) {}

  async execute(input: CreateWhatsAppAddonCheckoutInput): Promise<Output> {
    if (!canManageWhatsAppConnection(input.access)) {
      return new Output(
        false,
        [],
        ["Apenas o Master ou Manager autorizado pode contratar o WhatsApp Studio"],
        null,
      )
    }

    const alreadyActive = await this.hasTeamAddonAccess(input.access.teamId)
    if (alreadyActive) {
      return new Output(false, [], ["O WhatsApp Studio já está ativo para este time"], null)
    }

    const product = await this.repository.findActiveWhatsAppAddonProduct()
    if (!product) {
      return new Output(
        false,
        [],
        ["Produto add-on do WhatsApp Studio não configurado no catálogo"],
        null,
      )
    }

    const subscriptionWindow = this.repository.findMasterSubscriptionWindow
      ? await this.repository.findMasterSubscriptionWindow(input.access.teamId)
      : {
          cycle:
            (await this.repository.findMasterSubscriptionCycle?.(input.access.teamId)) ?? null,
          nextDueDate: null,
        }
    const { remainingMonths, maxMonths } = calculateRemainingFullMonths(
      subscriptionWindow.nextDueDate,
      subscriptionWindow.cycle,
    )

    if (
      input.billingCycle &&
      !isAddonCycleAllowedForSubscription(input.billingCycle, subscriptionWindow.cycle)
    ) {
      return new Output(
        false,
        [],
        ["O prazo do add-on não pode ser maior que o ciclo atual da sua assinatura"],
        null,
      )
    }

    const requestedMonths =
      typeof input.months === "number" && Number.isFinite(input.months)
        ? Math.trunc(input.months)
        : input.billingCycle
          ? resolveCycleMonths(input.billingCycle)
          : remainingMonths

    if (requestedMonths < 1 || requestedMonths > maxMonths) {
      return new Output(
        false,
        [],
        ["O prazo do add-on não pode ser maior que o ciclo atual da sua assinatura"],
        null,
      )
    }

    const selectedCycle = input.billingCycle ?? resolveAddonCycleForMonths(requestedMonths)
    const monthlyPrice =
      Number(product.priceMonthly) > 0 ? Number(product.priceMonthly) : WHATSAPP_STUDIO_MONTHLY_PRICE
    const totalAmount = Math.round(monthlyPrice * requestedMonths * 100) / 100
    const durationLabel = resolveAddonDurationLabel(requestedMonths)
    const productSlug = FEATURE_PRODUCT_SLUG_MAP[FEATURE_SLUGS.WHATSAPP] ?? "whatsapp"

    return this.createPlatformCheckout({
      productSlug,
      purchaseType: "feature_addon",
      profileId: input.access.profileId,
      teamId: input.access.teamId,
      billingType: input.billingType ?? "PIX",
      amount: totalAmount,
      quantity: requestedMonths,
      description: `Add-on ${product.name} — ${durationLabel}`,
      metadata: {
        productId: product.id,
        productName: product.name,
        teamId: input.access.teamId,
        featureSlug: FEATURE_SLUGS.WHATSAPP,
        billingCycle: selectedCycle,
        selectedMonths: requestedMonths,
        remainingMonths,
        maxMonths,
        monthlyPrice,
        currentSubscriptionCycle: subscriptionWindow.cycle,
      },
    })
  }
}

export const createWhatsAppStudioAddonCheckoutUseCase =
  new CreateWhatsAppStudioAddonCheckoutUseCase()
