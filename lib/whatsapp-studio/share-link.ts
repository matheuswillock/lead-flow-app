import { createPhoneContact, isPhoneCountryCode } from "@/lib/phone-contact"

export interface WhatsAppDestinationInput {
  useWhatsAppStudio: boolean
  supabaseId?: string | null
  leadId?: string | null
  phone?: string | null
  /** País do telefone (ISO). Sem ele, o número é tratado como brasileiro. */
  phoneCountry?: string | null
  message?: string | null
}

export interface WhatsAppDestinationResult {
  href: string
  isInternal: boolean
}

export function normalizeBrazilianWhatsAppDigits(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "")
  if (!digits) return ""
  return digits.length === 10 || digits.length === 11 ? `55${digits}` : digits
}

function resolveWhatsAppPhone(phone: string | null | undefined, country: string | null | undefined) {
  if (country && country !== "BR" && isPhoneCountryCode(country)) {
    const contact = createPhoneContact(phone, country)
    // Já validado pelo país: há números internacionais completos com menos de 12 dígitos.
    if (contact) return { digits: contact.phoneE164.replace(/\D/g, ""), isComplete: true }
  }
  const digits = normalizeBrazilianWhatsAppDigits(phone)
  return { digits, isComplete: digits.length >= 12 }
}

/**
 * Resolve o destino de compartilhamento/abertura via WhatsApp:
 * - Quando o time possui `FEATURE_SLUGS.WHATSAPP`, direciona para o WhatsApp Studio interno.
 * - Caso contrário, mantém o link externo `https://wa.me/...`.
 */
export function resolveWhatsAppDestinationUrl({
  useWhatsAppStudio,
  supabaseId,
  leadId,
  phone,
  phoneCountry,
  message,
}: WhatsAppDestinationInput): WhatsAppDestinationResult {
  const { digits: normalizedPhone, isComplete } = resolveWhatsAppPhone(phone, phoneCountry)
  const trimmedLeadId = leadId?.trim() || null
  const trimmedSupabaseId = supabaseId?.trim() || null
  const hasMessage = Boolean(message && message.trim().length > 0)

  if (useWhatsAppStudio && trimmedSupabaseId) {
    const query = new URLSearchParams()
    if (trimmedLeadId) query.set("leadId", trimmedLeadId)
    if (normalizedPhone.length >= 10) query.set("phone", normalizedPhone)
    if (hasMessage && message) query.set("text", message)
    const suffix = query.toString()
    const basePath = `/${encodeURIComponent(trimmedSupabaseId)}/whatsapp`
    return {
      href: suffix ? `${basePath}?${suffix}` : basePath,
      isInternal: true,
    }
  }

  const base = isComplete ? `https://wa.me/${normalizedPhone}` : "https://wa.me/"
  const href = hasMessage && message ? `${base}?text=${encodeURIComponent(message)}` : base
  return {
    href,
    isInternal: false,
  }
}
