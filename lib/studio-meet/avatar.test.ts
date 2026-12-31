import { describe, expect, it } from "bun:test"
import { getParticipantInitials, parseParticipantAvatarUrl } from "./avatar"

describe("studio-meet avatar helpers", () => {
  it("gera iniciais corretas para nomes simples, compostos e vazios", () => {
    expect(getParticipantInitials("Maria Silva")).toBe("MS")
    expect(getParticipantInitials("  João   Pedro   Alves  ")).toBe("JA")
    expect(getParticipantInitials("Matheus")).toBe("MA")
    expect(getParticipantInitials("")).toBe("CV")
  })

  it("extrai avatarUrl válido do metadata LiveKit", () => {
    expect(
      parseParticipantAvatarUrl(JSON.stringify({ role: "organizer", avatarUrl: "https://cdn.example/a.png" })),
    ).toBe("https://cdn.example/a.png")
    expect(parseParticipantAvatarUrl(JSON.stringify({ role: "guest", avatarUrl: null }))).toBeNull()
    expect(parseParticipantAvatarUrl("invalid-json")).toBeNull()
  })
})
