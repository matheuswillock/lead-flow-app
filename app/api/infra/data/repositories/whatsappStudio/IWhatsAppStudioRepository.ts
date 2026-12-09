export interface WhatsAppAddonProductCatalogItem {
  id: string
  name: string
  priceMonthly: number
}

export interface IWhatsAppStudioRepository {
  findActiveWhatsAppAddonProduct(): Promise<WhatsAppAddonProductCatalogItem | null>
}
