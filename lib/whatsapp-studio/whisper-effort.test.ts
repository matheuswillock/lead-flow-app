import { describe, expect, it } from "bun:test"
import {
  DEFAULT_WHISPER_EFFORT,
  resolveWhisperEffortLevel,
  resolveWhisperEffortParams,
} from "./whisper-effort"

describe("whisper-effort", () => {
  it("falls back to high effort for unknown or null values", () => {
    expect(resolveWhisperEffortLevel(null)).toBe(DEFAULT_WHISPER_EFFORT)
    expect(resolveWhisperEffortLevel("invalid")).toBe("high")
  })

  it("maps effort levels to Whisper decoding parameters", () => {
    expect(resolveWhisperEffortParams("low").beamSize).toBe(1)
    expect(resolveWhisperEffortParams("medium").beamSize).toBe(3)
    expect(resolveWhisperEffortParams("high").beamSize).toBe(5)
    expect(resolveWhisperEffortParams("max").beamSize).toBe(8)
    expect(resolveWhisperEffortParams("high")).toEqual({
      beamSize: 5,
      temperature: "0",
      vadFilter: "true",
    })
  })
})
