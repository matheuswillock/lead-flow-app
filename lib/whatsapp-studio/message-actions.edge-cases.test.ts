import { describe, expect, it } from "bun:test"
import {
  WHATSAPP_EDIT_WINDOW_MS,
  checkDeleteWhatsAppMessage,
  checkEditWhatsAppMessage,
} from "./message-actions"

const SENT_AT = new Date("2026-12-15T12:00:00Z")
const base = {
  direction: "outbound" as const,
  type: "text",
  sentByProfileId: "author",
  deletedAt: null,
  timestamp: SENT_AT,
}

describe("janela de edição do WhatsApp (bordas)", () => {
  it("usa exatamente 15 minutos como janela", () => {
    expect(WHATSAPP_EDIT_WINDOW_MS).toBe(15 * 60 * 1000)
  })

  it("permite editar exatamente no minuto 15 (limite inclusivo)", () => {
    const now = new Date(SENT_AT.getTime() + 15 * 60 * 1000)
    expect(checkEditWhatsAppMessage(base, "author", now)).toEqual({ allowed: true })
  })

  it("nega editar 1 ms depois do minuto 15", () => {
    const now = new Date(SENT_AT.getTime() + 15 * 60 * 1000 + 1)
    expect(checkEditWhatsAppMessage(base, "author", now)).toEqual({
      allowed: false,
      reason: "edit_window_expired",
    })
  })
})

describe("checkEditWhatsAppMessage (casos de borda)", () => {
  it("nega mensagem recebida mesmo dentro da janela e com sentByProfileId igual ao ator", () => {
    const inbound = { ...base, direction: "inbound" as const, sentByProfileId: "author" }
    expect(checkEditWhatsAppMessage(inbound, "author", SENT_AT)).toEqual({
      allowed: false,
      reason: "not_outbound",
    })
  })

  it("nega editar mensagem já apagada, mesmo para o autor dentro da janela", () => {
    expect(checkEditWhatsAppMessage({ ...base, deletedAt: SENT_AT }, "author", SENT_AT)).toEqual({
      allowed: false,
      reason: "already_deleted",
    })
  })

  it("nega mensagem enviada sem autor registrado (sentByProfileId null)", () => {
    expect(
      checkEditWhatsAppMessage({ ...base, sentByProfileId: null }, "author", SENT_AT),
    ).toEqual({ allowed: false, reason: "not_author" })
  })

  it("nega áudio, imagem e documento como não-texto", () => {
    for (const type of ["audio", "image", "video", "document"]) {
      expect(checkEditWhatsAppMessage({ ...base, type }, "author", SENT_AT)).toEqual({
        allowed: false,
        reason: "not_text",
      })
    }
  })

  it("timestamp à frente do relógio do servidor não estoura a janela (diferença negativa)", () => {
    // Documenta o comportamento atual: diferença negativa nunca passa de 15 min.
    const serverBehind = new Date(SENT_AT.getTime() - 60 * 1000)
    expect(checkEditWhatsAppMessage(base, "author", serverBehind)).toEqual({ allowed: true })
  })
})

describe("checkDeleteWhatsAppMessage (casos de borda)", () => {
  it("não tem janela de 15 min: o autor apaga mensagem antiga", () => {
    const yesterday = new Date(SENT_AT.getTime() - 24 * 60 * 60 * 1000)
    expect(
      checkDeleteWhatsAppMessage(
        { ...base, timestamp: yesterday },
        { profileId: "author", isMaster: false, role: "operator" },
      ),
    ).toEqual({ allowed: true })
  })

  it("nega apagar mensagem recebida, mesmo para master", () => {
    expect(
      checkDeleteWhatsAppMessage(
        { ...base, direction: "inbound" },
        { profileId: "x", isMaster: true, role: "manager" },
      ),
    ).toEqual({ allowed: false, reason: "not_outbound" })
  })

  it("nega apagar mensagem já apagada, mesmo para gestor", () => {
    expect(
      checkDeleteWhatsAppMessage(
        { ...base, deletedAt: SENT_AT },
        { profileId: "m", isMaster: false, role: "manager" },
      ),
    ).toEqual({ allowed: false, reason: "already_deleted" })
  })

  it("nega operador que não é autor mesmo com mensagem de tipo texto", () => {
    expect(
      checkDeleteWhatsAppMessage(base, { profileId: "op", isMaster: false, role: "operator" }),
    ).toEqual({ allowed: false, reason: "not_allowed_to_delete" })
  })
})
