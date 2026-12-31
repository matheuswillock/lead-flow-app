import { describe, expect, it } from "bun:test"
import { BackofficeEventNotifierService } from "./BackofficeEventNotifierService"
import { ADDON_PURCHASED_EVENT_KEY } from "./IBackofficeEventNotifierService"

describe("BackofficeEventNotifierService addon_purchased", () => {
  it("expõe addon_purchased no catálogo e renderiza payload com valores do adicional", () => {
    const service = new BackofficeEventNotifierService()
    const item = service.getEventCatalogItem(ADDON_PURCHASED_EVENT_KEY)

    expect(item.label).toBe("Compras adicionais")
    const rendered = service.renderEventBodyTemplate(
      ADDON_PURCHASED_EVENT_KEY,
      item.defaultBodyTemplate,
      {
        saleOrigin: "platform_purchase",
        saleId: "purchase-1",
        paymentId: "pay-1",
        buyerName: "Matheus",
        buyerEmail: "matheus@corretorstudio.com",
        addonName: "WhatsApp Studio",
        productSlug: "whatsapp",
        teamName: "Comercial SP",
        billingCycle: "Mensal",
        amountCents: 5990,
        paymentMethod: "PIX",
        provider: "ABACATE_PAY",
        confirmedAt: new Date("2026-12-30T18:00:00.000Z"),
      }
    )

    expect(rendered.ok).toBe(true)
    if (rendered.ok) {
      const payload = rendered.payload as Record<string, unknown>
      expect(payload.event).toBe("addon.purchased")
      expect(String(payload.message)).toContain("WhatsApp Studio")
    }
  })
})
