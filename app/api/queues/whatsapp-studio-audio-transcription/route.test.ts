import { describe, expect, it } from "bun:test"
import { Output } from "@/lib/output"
import { processWhatsAppStudioAudioTranscriptionMessage } from "./route"

describe("processWhatsAppStudioAudioTranscriptionMessage", () => {
  it("acks invalid payload without calling useCase", async () => {
    let called = false
    await processWhatsAppStudioAudioTranscriptionMessage(
      { teamId: "", conversationId: "", messageId: "", requestedByProfileId: "" },
      { messageId: "m-1", deliveryCount: 1 },
      {
        processQueued: async () => {
          called = true
          return new Output(true, [], [], null)
        },
      },
    )
    expect(called).toBe(false)
  })

  it("throws for retry when useCase returns invalid Output and dead-letter did not ack", async () => {
    await expect(
      processWhatsAppStudioAudioTranscriptionMessage(
        {
          teamId: "team-1",
          conversationId: "conv-1",
          messageId: "msg-1",
          requestedByProfileId: "user-1",
        },
        { messageId: "m-1", deliveryCount: 1 },
        { processQueued: async () => new Output(false, [], ["timeout"], null) },
        async () => false,
      ),
    ).rejects.toThrow("timeout")
  })
})
