import { describe, expect, it } from "bun:test"
import { BackofficeEventNotifierService } from "./BackofficeEventNotifierService"

describe("BackofficeEventNotifierService", () => {
  const service = new BackofficeEventNotifierService({
    deliver: async () => ({
      ok: true,
      statusCode: 200,
      responseBody: { received: true },
      errorMessage: null,
    }),
  })

  it("renderiza template padrão com saleOrigin e saleOriginLabel", () => {
    const template = service.getDefaultBodyTemplate()
    const rendered = service.renderBodyTemplate(template, {
      saleOrigin: "self_checkout",
      saleId: "sub_123",
      paymentId: "pay_456",
      buyerName: 'João "Corretor"\nSilva',
      buyerEmail: "joao@exemplo.com",
      buyerPhone: "11999990000",
      planName: "Corretor Studio Pro",
      amountCents: 29700,
      paymentMethod: "PIX",
      provider: "ASAAS",
      confirmedAt: new Date("2026-11-27T18:00:00.000Z"),
    })

    expect(rendered.ok).toBe(true)
    if (!rendered.ok) return

    const payload = rendered.payload as {
      event: string
      saleOrigin: string
      saleOriginLabel: string
      message: string
      data: {
        buyerName: string
        amountFormatted: string
      }
    }

    expect(payload.event).toBe("purchase.confirmed")
    expect(payload.saleOrigin).toBe("self_checkout")
    expect(payload.saleOriginLabel).toBe("Self-checkout")
    expect(payload.data.buyerName).toBe('João "Corretor"\nSilva')
    expect(payload.data.amountFormatted).toContain("297,00")
  })

  it("rejeita template que não gera objeto JSON válido", () => {
    const empty = service.renderBodyTemplate("   ", service.getSamplePayloadInput())
    expect(empty.ok).toBe(false)

    const invalid = service.renderBodyTemplate("{ invalid json", service.getSamplePayloadInput())
    expect(invalid.ok).toBe(false)

    const arrayRoot = service.renderBodyTemplate("[1, 2, 3]", service.getSamplePayloadInput())
    expect(arrayRoot.ok).toBe(false)
  })

  it("renderiza template do Discord com content e embeds válidos", () => {
    const rendered = service.renderBodyTemplate(
      service.getDiscordBodyTemplate(),
      service.getSamplePayloadInput()
    )

    expect(rendered.ok).toBe(true)
    if (!rendered.ok) return

    const payload = rendered.payload as {
      content: string
      embeds: Array<{ title: string; fields: Array<{ name: string; value: string }> }>
    }
    expect(payload.content).toContain("Maria Silva")
    expect(Array.isArray(payload.embeds)).toBe(true)
    expect(payload.embeds.length).toBeGreaterThan(0)
    expect(payload.embeds[0]?.fields.length).toBeGreaterThan(0)
  })

  it("renderiza templates para new_opportunity, studio_signup e critical_error", () => {
    const opp = service.renderEventBodyTemplate(
      "new_opportunity",
      service.getDefaultBodyTemplate("new_opportunity"),
      service.getSamplePayloadInput("new_opportunity")
    )
    expect(opp.ok).toBe(true)

    const signup = service.renderEventBodyTemplate(
      "studio_signup",
      service.getDefaultBodyTemplate("studio_signup"),
      service.getSamplePayloadInput("studio_signup")
    )
    expect(signup.ok).toBe(true)

    const err = service.renderEventBodyTemplate(
      "critical_error",
      service.getDefaultBodyTemplate("critical_error"),
      service.getSamplePayloadInput("critical_error")
    )
    expect(err.ok).toBe(true)

    const waitlistDefault = service.renderEventBodyTemplate(
      "waitlist_joined",
      service.getDefaultBodyTemplate("waitlist_joined"),
      service.getSamplePayloadInput("waitlist_joined")
    )
    expect(waitlistDefault.ok).toBe(true)

    const waitlistDiscord = service.renderEventBodyTemplate(
      "waitlist_joined",
      service.getDiscordBodyTemplate("waitlist_joined"),
      service.getSamplePayloadInput("waitlist_joined")
    )
    expect(waitlistDiscord.ok).toBe(true)
  })
})
