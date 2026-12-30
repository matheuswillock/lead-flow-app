import { describe, expect, it } from "bun:test"
import { isAudioRecordingEnabled } from "./audio-recording"

describe("isAudioRecordingEnabled", () => {
  it("permite gravar quando a liberação global está ativa", () => {
    expect(isAudioRecordingEnabled({ audioRecordingEnabled: true, audioRecordingTeamIds: [] }, "team-1"))
      .toBe(true)
  })

  it("permite os times explicitamente liberados mesmo com a liberação global desligada", () => {
    expect(isAudioRecordingEnabled({ audioRecordingEnabled: false, audioRecordingTeamIds: ["team-1"] }, "team-1"))
      .toBe(true)
  })

  it("nega gravação para os demais times", () => {
    expect(isAudioRecordingEnabled({ audioRecordingEnabled: false, audioRecordingTeamIds: ["team-2"] }, "team-1"))
      .toBe(false)
  })

  it("permite gravação para times liberados no grupo beta do WhatsApp Studio", () => {
    expect(
      isAudioRecordingEnabled(
        { audioRecordingEnabled: false, audioRecordingTeamIds: [] },
        "team-1",
        { hasWhatsAppBetaAccess: true },
      ),
    ).toBe(true)
  })
})
