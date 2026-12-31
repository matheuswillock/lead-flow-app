import { describe, expect, it } from "bun:test"
import type { WhatsAppMessage } from "../context/WhatsAppStudioTypes"
import { getMessageActions } from "./WhatsAppMessageContextMenu"

function makeMessage(overrides: Partial<WhatsAppMessage> = {}): WhatsAppMessage {
  return {
    id: "message-1",
    conversationId: "conversation-1",
    externalMessageId: "external-1",
    direction: "outbound",
    type: "text",
    content: "Oi",
    mediaUrl: null,
    mediaMimeType: null,
    mediaFileName: null,
    status: "failed",
    sentByProfileId: "profile-1",
    timestamp: "2026-12-15T12:00:00.000Z",
    editedAt: null,
    deletedAt: null,
    deliveredAt: null,
    readAt: null,
    sentBy: null,
    quoted: null,
    ...overrides,
  }
}

describe("getMessageActions", () => {
  it("does not offer outbound-only actions to inbound messages", () => {
    expect(getMessageActions(makeMessage({ direction: "inbound" }), true).map(({ key }) => key))
      .toEqual(["reply", "copy"])
  })

  it("includes Transcrever only for audio messages when canTranscribe is true", () => {
    const audioInbound = makeMessage({ direction: "inbound", type: "audio" })
    expect(getMessageActions(audioInbound, false, true).map(({ key }) => key)).toEqual([
      "reply",
      "copy",
      "transcribe",
    ])
    expect(getMessageActions(makeMessage({ direction: "inbound", type: "text" }), false, true).map(({ key }) => key)).toEqual([
      "reply",
      "copy",
    ])
  })

  it("disables Regenerar transcrição when attempts reach 3", () => {
    const completedAudio = makeMessage({
      direction: "inbound",
      type: "audio",
      transcriptionStatus: "completed",
      transcriptionAttempts: 3,
    })
    const transcribe = getMessageActions(completedAudio, false, true).find(
      (action) => action.key === "transcribe",
    )
    expect(transcribe?.label).toBe("Regenerar transcrição")
    expect(transcribe?.disabled).toBe(true)
  })
})
