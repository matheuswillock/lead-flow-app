import { prisma } from "@/app/api/infra/data/prisma"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import type {
  IWhatsAppStudioRepository,
  WhatsAppAddonProductCatalogItem,
} from "./IWhatsAppStudioRepository"

export class WhatsAppStudioRepository implements IWhatsAppStudioRepository {
  async findActiveWhatsAppAddonProduct(): Promise<WhatsAppAddonProductCatalogItem | null> {
    const product = await prisma.backofficeProduct.findFirst({
      where: {
        isActive: true,
        featureSlugs: { has: FEATURE_SLUGS.WHATSAPP },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        priceMonthly: true,
      },
    })

    if (!product || product.priceMonthly === null) {
      return null
    }

    const priceMonthly = Number(product.priceMonthly)
    if (!Number.isFinite(priceMonthly) || priceMonthly <= 0) {
      return null
    }

    return {
      id: product.id,
      name: product.name,
      priceMonthly,
    }
  }
}

export const whatsAppStudioRepository = new WhatsAppStudioRepository()
