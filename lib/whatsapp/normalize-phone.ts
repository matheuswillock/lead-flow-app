/**
 * Normalizes a phone string to digits only (E.164 without +).
 * Examples: "(11) 99999-9999" → "5511999999999", "+55 11 99999-9999" → "5511999999999",
 * "+1 202-555-0101" → "12025550101".
 */
export function normalizePhone(phone: string): string {
  const trimmed = phone.trim()
  const digits = trimmed.replace(/\D/g, "")

  if (trimmed.startsWith("+")) {
    return digits
  }

  if (digits.startsWith("55") && digits.length >= 12) {
    return digits
  }

  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`
  }

  return digits
}

/** Normalize a local or international phone to validated E.164 notation. */
export function normalizePhoneToE164(phone: string): string | null {
  const trimmed = phone.trim()
  let digits = trimmed.replace(/\D/g, "")
  if (!trimmed.startsWith("+") && (digits.length === 10 || digits.length === 11)) {
    digits = `55${digits}`
  }

  const normalized = `+${digits}`
  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : null
}
