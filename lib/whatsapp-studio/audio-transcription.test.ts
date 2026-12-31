import { describe, expect, it } from "bun:test"
import {
  canUserRequestAudioTranscription,
  isAudioTranscriptionEnabledForTeam,
} from "./audio-transcription"

describe("audio-transcription access helpers", () => {
  it("enables team when global flag is true", () => {
    expect(
      isAudioTranscriptionEnabledForTeam(
        { audioTranscriptionEnabled: true, audioTranscriptionTeamIds: [] },
        "team-1",
      ),
    ).toBe(true)
  })

  it("enables team when teamId is in audioTranscriptionTeamIds", () => {
    expect(
      isAudioTranscriptionEnabledForTeam(
        { audioTranscriptionEnabled: false, audioTranscriptionTeamIds: ["team-1"] },
        "team-1",
      ),
    ).toBe(true)
    expect(
      isAudioTranscriptionEnabledForTeam(
        { audioTranscriptionEnabled: false, audioTranscriptionTeamIds: ["team-1"] },
        "team-2",
      ),
    ).toBe(false)
  })

  it("allows transcription request only when both team is in beta and user is in allowlist", () => {
    const config = {
      audioTranscriptionEnabled: false,
      audioTranscriptionTeamIds: ["team-1"],
      audioTranscriptionUserIds: ["user-a"],
    }

    expect(canUserRequestAudioTranscription(config, { teamId: "team-1", profileId: "user-a" })).toBe(
      true,
    )
    expect(canUserRequestAudioTranscription(config, { teamId: "team-1", profileId: "user-b" })).toBe(
      false,
    )
    expect(canUserRequestAudioTranscription(config, { teamId: "team-2", profileId: "user-a" })).toBe(
      false,
    )
  })
})
