import { describe, expect, it } from "bun:test"
import { hasVisibleMessageBubble } from "./whatsAppMessageRules"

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
