import { describe, expect, it } from "bun:test"
import {
  isCameraQualitySupported,
  STUDIO_MEET_CAMERA_QUALITY_OPTIONS,
} from "./recording-config"

describe("recording-config", () => {
  it("desabilita 1080p quando a câmera suporta no máximo 720p", () => {
    const fhd = STUDIO_MEET_CAMERA_QUALITY_OPTIONS.find((o) => o.key === "1080p")!
    const hd = STUDIO_MEET_CAMERA_QUALITY_OPTIONS.find((o) => o.key === "720p")!

    expect(isCameraQualitySupported(fhd, 720, 1280)).toBe(false)
    expect(isCameraQualitySupported(hd, 720, 1280)).toBe(true)
  })

  it("habilita 1080p quando a câmera suporta Full HD", () => {
    const fhd = STUDIO_MEET_CAMERA_QUALITY_OPTIONS.find((o) => o.key === "1080p")!
    expect(isCameraQualitySupported(fhd, 1080, 1920)).toBe(true)
  })
})
