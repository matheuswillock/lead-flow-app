import { describe, expect, it } from "bun:test"
import {
  formatMessageDayLabel,
  getMessageDayKey,
  hasVisibleMessageBubble,
} from "./whatsAppMessageRules"

describe("hasVisibleMessageBubble", () => {
  it("does not render D-API placeholder text as a second bubble for audio", () => {
    expect(
      hasVisibleMessageBubble({
        type: "audio",
        content: "Audio message",
        quoted: null,
        deletedAt: null,
      }),
    ).toBe(false)
  })

  it("keeps an actual audio caption", () => {
    expect(
      hasVisibleMessageBubble({
        type: "audio",
        content: "Escute quando puder",
        quoted: null,
        deletedAt: null,
      }),
    ).toBe(true)
  })

  it("keeps text bubbles for captions and other message types", () => {
    expect(
      hasVisibleMessageBubble({
        type: "text",
        content: "Hello",
        quoted: null,
        deletedAt: null,
      }),
    ).toBe(true)
  })
})

describe("message day formatting", () => {
  it("formats Hoje, Ontem and dd/MM/yyyy according to calendar day", () => {
    const now = new Date(2026, 11, 30, 14, 0, 0)
    const todayIso = new Date(2026, 11, 30, 9, 15, 0).toISOString()
    const yesterdayIso = new Date(2026, 11, 29, 22, 10, 0).toISOString()
    const olderIso = new Date(2026, 11, 20, 11, 0, 0).toISOString()

    expect(formatMessageDayLabel(todayIso, now)).toBe("Hoje")
    expect(formatMessageDayLabel(yesterdayIso, now)).toBe("Ontem")
    expect(formatMessageDayLabel(olderIso, now)).toBe("20/12/2026")
    expect(getMessageDayKey(todayIso)).not.toBe(getMessageDayKey(yesterdayIso))
  })
})
