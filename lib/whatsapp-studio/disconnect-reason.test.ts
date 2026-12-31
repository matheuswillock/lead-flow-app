import { describe, expect, it } from "bun:test"
import { resolveWhatsAppDisconnectReason } from "./disconnect-reason"

describe("resolveWhatsAppDisconnectReason", () => {
  it("traduz motivo da D-API com código HTTP sem expor o código", () => {
    const message = resolveWhatsAppDisconnectReason("401: logged out from another device", "logged_out")
    expect(message).toBe("O WhatsApp foi desconectado no celular ou em outro aparelho conectado.")
    expect(message).not.toContain("401")
  })

  it("traduz motivos internos conhecidos", () => {
    expect(resolveWhatsAppDisconnectReason("manual_disconnect", "disconnected")).toBe(
      "A conexão foi encerrada manualmente nas configurações.",
    )
    expect(resolveWhatsAppDisconnectReason("time_excluido", "disconnected")).toBe(
      "O time foi excluído e a conexão foi encerrada.",
    )
    expect(resolveWhatsAppDisconnectReason(null, "qrcode_timeout")).toBe(
      "O tempo do QR Code expirou antes da leitura.",
    )
  })

  it("usa fallback em português sem código HTTP quando o motivo é desconhecido", () => {
    const message = resolveWhatsAppDisconnectReason("503: upstream socket reset unknown", "disconnected")
    expect(message).toBe(
      "A conexão com o WhatsApp foi encerrada. Reconecte o aparelho para retomar o atendimento.",
    )
    expect(message).not.toContain("503")
    expect(message).not.toContain("upstream")
  })

  it("retorna null quando conectado e sem motivo", () => {
    expect(resolveWhatsAppDisconnectReason(null, "connected")).toBeNull()
  })
})
