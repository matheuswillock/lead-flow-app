import { describe, expect, it } from "bun:test"
import { LiveKitNotConfiguredError, LiveKitRoomService } from "./LiveKitRoomService"

describe("LiveKitRoomService", () => {
  it("throws LiveKitNotConfiguredError when Backoffice config is missing", async () => {
    const service = new LiveKitRoomService(async () => null)
    await expect(
      service.createParticipantToken({
        roomName: "cs-1234-5678",
        identity: "user-1",
        name: "Matheus",
        role: "organizer",
        canShareScreen: true,
      }),
    ).rejects.toThrow(LiveKitNotConfiguredError)
  })

  it("issues a valid JWT participant token without roomAdmin grant", async () => {
    const service = new LiveKitRoomService(async () => ({
      livekitUrl: "wss://test.livekit.cloud",
      apiKey: "devkey",
      apiSecret: "devsecret-at-least-32-chars-long-000",
      updatedAt: null,
    }))

    const jwt = await service.createParticipantToken({
      roomName: "cs-1234-5678",
      identity: "guest-abc",
      name: "Convidado",
      role: "guest",
      canShareScreen: false,
    })

    expect(typeof jwt).toBe("string")
    const payload = JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString("utf8")) as {
      video?: { roomJoin?: boolean; roomAdmin?: boolean; room?: string }
      metadata?: string
    }
    expect(payload.video?.roomJoin).toBe(true)
    expect(payload.video?.room).toBe("cs-1234-5678")
    expect(payload.video?.roomAdmin).toBeUndefined()
    expect(payload.metadata).toContain('"role":"guest"')
  })
})
