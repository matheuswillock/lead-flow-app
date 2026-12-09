import { Output } from "@/lib/output"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"
import { platformCheckoutUseCase } from "@/app/api/useCases/platformCheckout/PlatformCheckoutUseCase"
import { FEATURE_PRODUCT_SLUG_MAP } from "@/lib/features/feature-product-slug-map"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { canManageWhatsAppConnection } from "@/lib/whatsapp-studio/access"

export type CreateWhatsAppAddonCheckoutInput = {
  access: TeamAccess
  billingType?: "PIX" | "CREDIT_CARD"
}

export class CreateWhatsAppStudioAddonCheckoutUseCase {
  constructor(
    private readonly repository: Pick<IWhatsAppStudioRepository, "findActiveWhatsAppAddonProduct"> = whatsAppStudioRepository,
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

    const productSlug = FEATURE_PRODUCT_SLUG_MAP[FEATURE_SLUGS.WHATSAPP] ?? "whatsapp"
    return this.createPlatformCheckout({
      productSlug,
      purchaseType: "feature_addon",
      profileId: input.access.profileId,
      teamId: input.access.teamId,
      billingType: input.billingType ?? "PIX",
      amount: product.priceMonthly,
      description: `Add-on ${product.name}`,
      metadata: {
        productId: product.id,
        teamId: input.access.teamId,
        featureSlug: FEATURE_SLUGS.WHATSAPP,
      },
    })
  }
}

export const createWhatsAppStudioAddonCheckoutUseCase =
  new CreateWhatsAppStudioAddonCheckoutUseCase()
