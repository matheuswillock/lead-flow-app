import { describe, expect, it } from "bun:test"
import { checkDeleteWhatsAppMessage, checkEditWhatsAppMessage } from "./message-actions"

const SENT_AT = new Date("2026-12-15T12:00:00Z")
const base = {
  direction: "outbound" as const,
  type: "text",
  sentByProfileId: "author",
  deletedAt: null,
  timestamp: SENT_AT,
}

describe("checkEditWhatsAppMessage", () => {
  it("permite o autor editar texto enviado há menos de 15 min", () => {
    const now = new Date(SENT_AT.getTime() + 14 * 60 * 1000)
    expect(checkEditWhatsAppMessage(base, "author", now)).toEqual({ allowed: true })
  })

  it("nega quem não é o autor, mesmo sendo manager", () => {
    expect(checkEditWhatsAppMessage(base, "other", SENT_AT)).toEqual({
      allowed: false,
      reason: "not_author",
    })
  })

  it("nega depois da janela de 15 min", () => {
    const now = new Date(SENT_AT.getTime() + 16 * 60 * 1000)
    expect(checkEditWhatsAppMessage(base, "author", now)).toEqual({
      allowed: false,
      reason: "edit_window_expired",
    })
  })

  it("nega mensagem recebida, apagada ou que não é texto", () => {
    expect(checkEditWhatsAppMessage({ ...base, direction: "inbound" }, "author", SENT_AT)).toEqual({
      allowed: false,
      reason: "not_outbound",
    })
    expect(checkEditWhatsAppMessage({ ...base, deletedAt: SENT_AT }, "author", SENT_AT)).toEqual({
      allowed: false,
      reason: "already_deleted",
    })
    expect(checkEditWhatsAppMessage({ ...base, type: "image" }, "author", SENT_AT)).toEqual({
      allowed: false,
      reason: "not_text",
    })
  })
})

describe("checkDeleteWhatsAppMessage", () => {
  it("permite o autor apagar", () => {
    expect(
      checkDeleteWhatsAppMessage(base, { profileId: "author", isMaster: false, role: "operator" }),
    ).toEqual({ allowed: true })
  })

  it("permite manager e master apagar mensagem de outro operador", () => {
    expect(
      checkDeleteWhatsAppMessage(base, { profileId: "m", isMaster: false, role: "manager" }),
    ).toEqual({ allowed: true })
    expect(
      checkDeleteWhatsAppMessage(base, { profileId: "x", isMaster: true, role: "operator" }),
    ).toEqual({ allowed: true })
  })

  it("nega operador alheio e backoffice", () => {
    expect(
      checkDeleteWhatsAppMessage(base, { profileId: "other", isMaster: false, role: "operator" }),
    ).toEqual({ allowed: false, reason: "not_allowed_to_delete" })
    expect(
      checkDeleteWhatsAppMessage(base, { profileId: "bo", isMaster: false, role: "backoffice" }),
    ).toEqual({ allowed: false, reason: "not_allowed_to_delete" })
  })
})
