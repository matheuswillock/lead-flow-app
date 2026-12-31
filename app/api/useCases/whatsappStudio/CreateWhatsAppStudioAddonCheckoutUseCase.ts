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
  isAddonCycleAllowedForSubscription,
  resolveAddonCycleLabel,
  resolveCycleMonths,
} from "@/lib/whatsapp-studio/addon-cycles"

export type CreateWhatsAppAddonCheckoutInput = {
  access: TeamAccess
  billingType?: "PIX" | "CREDIT_CARD"
  billingCycle?: SelfCheckoutCycle
}

export class CreateWhatsAppStudioAddonCheckoutUseCase {
  constructor(
    private readonly repository: Pick<
      IWhatsAppStudioRepository,
      "findActiveWhatsAppAddonProduct"
    > &
      Partial<Pick<IWhatsAppStudioRepository, "findMasterSubscriptionCycle">> =
      whatsAppStudioRepository,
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

    const currentSubscriptionCycle =
      (await this.repository.findMasterSubscriptionCycle?.(input.access.teamId)) ?? null
    const requestedCycle: SelfCheckoutCycle = input.billingCycle ?? "monthly"

    if (
      input.billingCycle &&
      !isAddonCycleAllowedForSubscription(requestedCycle, currentSubscriptionCycle)
    ) {
      return new Output(
        false,
        [],
        ["O prazo do add-on não pode ser maior que o ciclo atual da sua assinatura"],
        null,
      )
    }

    const cycleMonths = resolveCycleMonths(requestedCycle)
    const monthlyPrice =
      Number(product.priceMonthly) > 0 ? Number(product.priceMonthly) : WHATSAPP_STUDIO_MONTHLY_PRICE
    const totalAmount = Math.round(monthlyPrice * cycleMonths * 100) / 100
    const cycleLabel = resolveAddonCycleLabel(requestedCycle)
    const productSlug = FEATURE_PRODUCT_SLUG_MAP[FEATURE_SLUGS.WHATSAPP] ?? "whatsapp"

    return this.createPlatformCheckout({
      productSlug,
      purchaseType: "feature_addon",
      profileId: input.access.profileId,
      teamId: input.access.teamId,
      billingType: input.billingType ?? "PIX",
      amount: totalAmount,
      quantity: cycleMonths,
      description: `Add-on ${product.name} — ${cycleLabel}`,
      metadata: {
        productId: product.id,
        productName: product.name,
        teamId: input.access.teamId,
        featureSlug: FEATURE_SLUGS.WHATSAPP,
        billingCycle: requestedCycle,
        cycleMonths,
        monthlyPrice,
        currentSubscriptionCycle,
      },
    })
  }
}

export const createWhatsAppStudioAddonCheckoutUseCase =
  new CreateWhatsAppStudioAddonCheckoutUseCase()
