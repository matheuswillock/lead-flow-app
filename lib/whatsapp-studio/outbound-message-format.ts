export function extractOperatorFirstName(fullName: string | null | undefined): string | null {
  const trimmed = fullName?.trim()
  if (!trimmed) return null
  const firstWord = trimmed.split(/\s+/)[0]
  return firstWord || null
}

export function formatOutboundOperatorText(
  text: string | null | undefined,
  operatorName: string | null | undefined,
): string {
  const trimmedText = text?.trim() ?? ""
  if (!trimmedText) return ""
  const firstName = extractOperatorFirstName(operatorName)
  if (!firstName) return trimmedText

  const prefix = `*${firstName}:*`
  if (trimmedText.startsWith(`${prefix}\n`) || trimmedText === prefix) {
    return trimmedText
  }
  return `${prefix}\n${trimmedText}`
}
