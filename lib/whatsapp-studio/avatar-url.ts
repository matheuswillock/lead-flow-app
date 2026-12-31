const WHATSAPP_CDN_HOST_SUFFIXES = [".whatsapp.net", ".fbcdn.net"]

/**
 * URLs do CDN do WhatsApp (`pps.whatsapp.net`) expiram no parâmetro hexadecimal `oe`
 * (timestamp Unix em segundos). Quando ausente ou expirada, precisa ser reconsultada na D-API.
 */
export function isWhatsAppAvatarUrlExpired(
  url: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!url?.trim()) return true
  try {
    const parsed = new URL(url)
    const isWhatsAppCdn = WHATSAPP_CDN_HOST_SUFFIXES.some((suffix) =>
      parsed.hostname.toLowerCase().endsWith(suffix),
    )
    if (!isWhatsAppCdn) return false
    const oeHex = parsed.searchParams.get("oe")
    if (!oeHex || !/^[0-9a-f]+$/i.test(oeHex)) return false
    const expiresAtMs = Number.parseInt(oeHex, 16) * 1000
    return Number.isFinite(expiresAtMs) && expiresAtMs <= nowMs
  } catch {
    return true
  }
}
