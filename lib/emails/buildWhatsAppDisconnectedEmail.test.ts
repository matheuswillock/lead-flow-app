import { describe, expect, it } from "bun:test"
import { buildWhatsAppDisconnectedEmail } from "./buildWhatsAppDisconnectedEmail"

describe("buildWhatsAppDisconnectedEmail", () => {
  it("gera HTML com botão de reconexão e escapa campos dinâmicos", () => {
    const html = buildWhatsAppDisconnectedEmail({
      masterName: "Bruno <Admin>",
      teamName: "Backstage & Seguros",
      reconnectUrl: "https://www.corretorstudio.com/supa-1/whatsapp/configuracoes",
      reason: "401: logged out from another device",
    })

    expect(html).toContain("Bruno &lt;Admin&gt;")
    expect(html).toContain("Backstage &amp; Seguros")
    expect(html).toContain("https://www.corretorstudio.com/supa-1/whatsapp/configuracoes")
    expect(html).toContain("Reconectar WhatsApp")
    expect(html).toContain("O WhatsApp foi desconectado no celular ou em outro aparelho conectado.")
    expect(html).not.toContain("401")
  })
})
