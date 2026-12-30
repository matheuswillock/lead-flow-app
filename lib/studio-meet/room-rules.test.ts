import { describe, expect, it } from "bun:test"
import {
  buildStudioMeetRoomCode,
  canExtendStudioMeetRoom,
  isStudioMeetUrl,
  isWithinStudioMeetJoinWindow,
} from "./room-rules"

describe("studio-meet room-rules", () => {
  it("generates 128-bit entropy cs-xxxxxxxx-... room codes", () => {
    const code = buildStudioMeetRoomCode()
    expect(code).toMatch(/^cs-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}$/)
  })

  it("detects Studio Meet URLs vs Google Meet URLs", () => {
    expect(isStudioMeetUrl("https://www.corretorstudio.com/studio-meet/cs-1234-abcd")).toBe(true)
    expect(isStudioMeetUrl("/studio-meet/cs-1234-abcd")).toBe(true)
    expect(isStudioMeetUrl("https://meet.google.com/abc-defg-hij")).toBe(false)
    expect(isStudioMeetUrl(null)).toBe(false)
  })

  it("enforces join window starting 15 minutes before startsAt until endsAt", () => {
    const startsAt = new Date("2026-12-25T15:00:00Z")
    const endsAt = new Date("2026-12-25T15:30:00Z")

    expect(
      isWithinStudioMeetJoinWindow(startsAt, endsAt, new Date("2026-12-25T14:44:59Z")),
    ).toMatchObject({ allowed: false, reason: "too_early" })

    expect(
      isWithinStudioMeetJoinWindow(startsAt, endsAt, new Date("2026-12-25T14:45:00Z")),
    ).toMatchObject({ allowed: true, reason: null })

    expect(
      isWithinStudioMeetJoinWindow(startsAt, endsAt, new Date("2026-12-25T15:30:01Z")),
    ).toMatchObject({ allowed: false, reason: "ended" })
  })

  it("caps extensions at +45 minutes", () => {
    expect(canExtendStudioMeetRoom(0, 15)).toBe(true)
    expect(canExtendStudioMeetRoom(30, 15)).toBe(true)
    expect(canExtendStudioMeetRoom(45, 15)).toBe(false)
  })
})
