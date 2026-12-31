export const STUDIO_MEET_DEFAULT_CHUNK_MINUTES = 3
export const STUDIO_MEET_MIN_CHUNK_MINUTES = 1
export const STUDIO_MEET_MAX_CHUNK_MINUTES = 10

export const STUDIO_MEET_DEFAULT_RETENTION_DAYS = 30
export const STUDIO_MEET_MIN_RETENTION_DAYS = 1
export const STUDIO_MEET_MAX_RETENTION_DAYS = 365

export type StudioMeetRecordingQualityPreset = "480p" | "720p"

export const STUDIO_MEET_RECORDING_QUALITY_PRESETS: Record<
  StudioMeetRecordingQualityPreset,
  {
    label: string
    width: number
    height: number
    fps: number
    videoBitsPerSecond: number
    audioBitsPerSecond: number
  }
> = {
  "480p": {
    label: "Econômica (480p · 15 fps)",
    width: 854,
    height: 480,
    fps: 15,
    videoBitsPerSecond: 450_000,
    audioBitsPerSecond: 32_000,
  },
  "720p": {
    label: "Padrão HD (720p · 15 fps)",
    width: 1280,
    height: 720,
    fps: 15,
    videoBitsPerSecond: 700_000,
    audioBitsPerSecond: 32_000,
  },
}

export type StudioMeetCameraQualityKey = "1080p" | "720p" | "540p" | "360p"

export interface StudioMeetCameraQualityOption {
  key: StudioMeetCameraQualityKey
  label: string
  width: number
  height: number
  frameRate: number
  maxBitrate: number
}

export const STUDIO_MEET_CAMERA_QUALITY_OPTIONS: StudioMeetCameraQualityOption[] = [
  {
    key: "1080p",
    label: "Full HD (1080p)",
    width: 1920,
    height: 1080,
    frameRate: 30,
    maxBitrate: 2_500_000,
  },
  {
    key: "720p",
    label: "Alta (720p)",
    width: 1280,
    height: 720,
    frameRate: 30,
    maxBitrate: 1_500_000,
  },
  {
    key: "540p",
    label: "Média (540p)",
    width: 960,
    height: 540,
    frameRate: 24,
    maxBitrate: 900_000,
  },
  {
    key: "360p",
    label: "Econômica (360p)",
    width: 640,
    height: 360,
    frameRate: 24,
    maxBitrate: 500_000,
  },
]

export function normalizeRecordingQualityPreset(
  value: string | null | undefined,
): StudioMeetRecordingQualityPreset {
  return value === "480p" ? "480p" : "720p"
}

export function clampRecordingChunkDurationMinutes(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return STUDIO_MEET_DEFAULT_CHUNK_MINUTES
  }
  return Math.min(
    STUDIO_MEET_MAX_CHUNK_MINUTES,
    Math.max(STUDIO_MEET_MIN_CHUNK_MINUTES, Math.round(value)),
  )
}

export function clampRecordingRetentionDays(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return STUDIO_MEET_DEFAULT_RETENTION_DAYS
  }
  return Math.min(
    STUDIO_MEET_MAX_RETENTION_DAYS,
    Math.max(STUDIO_MEET_MIN_RETENTION_DAYS, Math.round(value)),
  )
}

export function isCameraQualitySupported(
  option: StudioMeetCameraQualityOption,
  maxSupportedHeight: number | null,
  maxSupportedWidth: number | null,
): boolean {
  if (maxSupportedHeight === null && maxSupportedWidth === null) {
    return true
  }
  const heightOk = maxSupportedHeight === null || maxSupportedHeight >= option.height
  const widthOk = maxSupportedWidth === null || maxSupportedWidth >= option.width
  return heightOk && widthOk
}
