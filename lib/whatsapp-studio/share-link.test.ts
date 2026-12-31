import { describe, expect, it } from "bun:test"
import { resolveWhatsAppDestinationUrl } from "./share-link"

describe("resolveWhatsAppDestinationUrl", () => {
  it("direciona para o WhatsApp Studio com leadId, phone e text quando a feature está habilitada", () => {
    const result = resolveWhatsAppDestinationUrl({
      useWhatsAppStudio: true,
      supabaseId: "supa-1",
      leadId: "lead-123",
      phone: "(11) 98765-4321",
      message: "Olá, segue sua cotação",
    })

    expect(result.isInternal).toBe(true)
    expect(result.href).toBe(
      "/supa-1/whatsapp?leadId=lead-123&phone=5511987654321&text=Ol%C3%A1%2C+segue+sua+cota%C3%A7%C3%A3o",
    )
  })

  it("direciona para o WhatsApp Studio apenas com text quando não há destinatário (LeadDialog)", () => {
    const result = resolveWhatsAppDestinationUrl({
      useWhatsAppStudio: true,
      supabaseId: "supa-1",
      message: "Lead: Maria\nhttps://app.test/l/1",
    })

    expect(result.isInternal).toBe(true)
    expect(result.href).toBe(
      "/supa-1/whatsapp?text=Lead%3A+Maria%0Ahttps%3A%2F%2Fapp.test%2Fl%2F1",
    )
  })

  it("direciona para o WhatsApp Studio apenas com phone quando não há leadId", () => {
    const result = resolveWhatsAppDestinationUrl({
      useWhatsAppStudio: true,
      supabaseId: "supa-1",
      phone: "11999998888",
    })

    expect(result.isInternal).toBe(true)
    expect(result.href).toBe("/supa-1/whatsapp?phone=5511999998888")
  })

  it("mantém wa.me quando a feature WhatsApp não está habilitada no time", () => {
    const withPhone = resolveWhatsAppDestinationUrl({
      useWhatsAppStudio: false,
      supabaseId: "supa-1",
      leadId: "lead-123",
      phone: "11987654321",
      message: "Olá!",
    })
    expect(withPhone).toEqual({
      href: "https://wa.me/5511987654321?text=Ol%C3%A1!",
      isInternal: false,
    })

    const withoutPhone = resolveWhatsAppDestinationUrl({
      useWhatsAppStudio: false,
      supabaseId: "supa-1",
      message: "Compartilhar",
    })
    expect(withoutPhone).toEqual({
      href: "https://wa.me/?text=Compartilhar",
      isInternal: false,
    })
  })

  it("usa o código do país quando o telefone não é brasileiro", () => {
    const base = { useWhatsAppStudio: false, phone: "2125550123" }
    expect(resolveWhatsAppDestinationUrl({ ...base, phoneCountry: "US" }).href).toContain("wa.me/12125550123")
    expect(resolveWhatsAppDestinationUrl(base).href).toContain("wa.me/552125550123")
  })
})
