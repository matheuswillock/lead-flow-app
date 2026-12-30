export function getParticipantInitials(name: string | null | undefined): string {
  const cleaned = (name ?? "").trim().replace(/\s+/g, " ")
  if (!cleaned) return "CV"

  const parts = cleaned.split(" ").filter(Boolean)
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  const first = parts[0][0] ?? ""
  const last = parts[parts.length - 1][0] ?? ""
  return `${first}${last}`.toUpperCase() || "CV"
}

export function parseParticipantAvatarUrl(metadata: string | null | undefined): string | null {
  if (!metadata) return null
  try {
    const parsed = JSON.parse(metadata) as { avatarUrl?: unknown }
    return typeof parsed.avatarUrl === "string" && parsed.avatarUrl.trim().length > 0
      ? parsed.avatarUrl.trim()
      : null
  } catch {
    return null
  }
}
