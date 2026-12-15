import { describe, expect, it } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"
import { WhatsAppStatusTick } from "./WhatsAppStatusTick"

describe("WhatsAppStatusTick", () => {
  it("sent usa check simples em muted", () => {
    const html = renderToStaticMarkup(<WhatsAppStatusTick status="sent" />)
    expect(html).toContain('aria-label="Mensagem enviada"')
    expect(html).toContain("text-muted-foreground")
  })

  it("delivered usa check duplo em muted", () => {
    const html = renderToStaticMarkup(<WhatsAppStatusTick status="delivered" />)
    expect(html).toContain('aria-label="Mensagem entregue"')
    expect(html).toContain("text-muted-foreground")
  })

  it("read usa check duplo na cor info", () => {
    const html = renderToStaticMarkup(<WhatsAppStatusTick status="read" />)
    expect(html).toContain('aria-label="Mensagem lida"')
    expect(html).toContain("text-info")
  })
})
