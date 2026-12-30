import { randomBytes } from "node:crypto"

export const STUDIO_MEET_MAX_PARTICIPANTS = 15
export const STUDIO_MEET_EMPTY_TIMEOUT_SECONDS = 600
export const STUDIO_MEET_OPEN_BEFORE_MINUTES = 15
export const STUDIO_MEET_EXTENSION_STEP_MINUTES = 15
export const STUDIO_MEET_MAX_EXTENSION_MINUTES = 45

export function buildStudioMeetRoomCode(): string {
  const raw = randomBytes(16).toString("hex")
  return `cs-${raw.slice(0, 8)}-${raw.slice(8, 16)}-${raw.slice(16, 24)}-${raw.slice(24, 32)}`
}

export function buildStudioMeetPath(code: string): string {
  return `/studio-meet/${encodeURIComponent(code)}`
}

export function isStudioMeetUrl(url: string | null | undefined): boolean {
  if (!url) return false
  const trimmed = url.trim()
  if (!trimmed) return false
  if (trimmed.startsWith("/studio-meet/")) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.pathname.startsWith("/studio-meet/")
  } catch {
    return false
  }
}

export function isWithinStudioMeetJoinWindow(
  startsAt: Date,
  endsAt: Date,
  now: Date = new Date(),
): { allowed: boolean; reason: "too_early" | "ended" | null; opensAt: Date } {
  const opensAt = new Date(startsAt.getTime() - STUDIO_MEET_OPEN_BEFORE_MINUTES * 60_000)
  if (now.getTime() < opensAt.getTime()) {
    return { allowed: false, reason: "too_early", opensAt }
  }
  if (now.getTime() > endsAt.getTime()) {
    return { allowed: false, reason: "ended", opensAt }
  }
  return { allowed: true, reason: null, opensAt }
}

export function canExtendStudioMeetRoom(
  currentExtendedMinutes: number,
  incrementMinutes: number = STUDIO_MEET_EXTENSION_STEP_MINUTES,
): boolean {
  if (incrementMinutes <= 0) return false
  return currentExtendedMinutes + incrementMinutes <= STUDIO_MEET_MAX_EXTENSION_MINUTES
}
