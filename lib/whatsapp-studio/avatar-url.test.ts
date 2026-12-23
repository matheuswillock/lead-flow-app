import { describe, expect, it } from "bun:test"
import { isWhatsAppAvatarUrlExpired } from "./avatar-url"

describe("isWhatsAppAvatarUrlExpired", () => {
  it("retorna true quando a URL está vazia", () => {
    expect(isWhatsAppAvatarUrlExpired(null)).toBe(true)
    expect(isWhatsAppAvatarUrlExpired("")).toBe(true)
  })

  it("retorna true para URL do WhatsApp CDN com oe expirado", () => {
    const url =
      "https://pps.whatsapp.net/v/t61.24694-24/foto.jpg?oe=6A79E736&_nc_sid=5e03e0"
    const afterExpiry = new Date("2026-12-23T19:00:00.000Z").getTime()
    expect(isWhatsAppAvatarUrlExpired(url, afterExpiry)).toBe(true)
  })

  it("retorna false para URL do WhatsApp CDN com oe ainda válido", () => {
    const url =
      "https://pps.whatsapp.net/v/t61.24694-24/foto.jpg?oe=6A79E736&_nc_sid=5e03e0"
    const beforeExpiry = new Date("2026-08-01T00:00:00.000Z").getTime()
    expect(isWhatsAppAvatarUrlExpired(url, beforeExpiry)).toBe(false)
  })

  it("retorna false para URLs externas que não são do CDN do WhatsApp", () => {
    expect(isWhatsAppAvatarUrlExpired("https://cdn.example.com/avatar.jpg")).toBe(false)
  })
})
