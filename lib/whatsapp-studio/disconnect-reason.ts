export type WhatsAppDisconnectStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "logged_out"
  | "qrcode_timeout"

const DISCONNECT_REASON_RULES: Array<{ match: RegExp; copy: string }> = [
  {
    match: /^manual_disconnect$|disconnected by user/i,
    copy: "A conexão foi encerrada manualmente nas configurações.",
  },
  {
    match: /^time_excluido$/i,
    copy: "O time foi excluído e a conexão foi encerrada.",
  },
  {
    match: /logged out|another device|device.?removed|companion/i,
    copy: "O WhatsApp foi desconectado no celular ou em outro aparelho conectado.",
  },
  {
    match: /qrcode_timeout|qr.*(timeout|expired)/i,
    copy: "O tempo do QR Code expirou antes da leitura.",
  },
  {
    match: /conflict|replaced|another session/i,
    copy: "A sessão foi substituída por outra conexão no mesmo número.",
  },
  {
    match: /banned|blocked|restricted/i,
    copy: "O número sofreu uma restrição ou bloqueio no WhatsApp.",
  },
  {
    match: /unauthorized|forbidden|invalid session|auth/i,
    copy: "A sessão perdeu a autorização e precisa ser pareada novamente.",
  },
  {
    match: /connection (closed|lost)|\bstream\b|restart|timed? ?out|unavailable/i,
    copy: "A conexão com o WhatsApp foi interrompida temporariamente.",
  },
]

const FALLBACK_DISCONNECT_COPY =
  "A conexão com o WhatsApp foi encerrada. Reconecte o aparelho para retomar o atendimento."

function stripStatusCodePrefix(raw: string): string {
  return raw.replace(/^\d{3}\s*[:\-]\s*/u, "").trim()
}

/**
 * Traduz motivos técnicos da D-API para português claro, sem códigos HTTP,
 * com fallback seguro caso chegue uma mensagem não mapeada.
 */
export function resolveWhatsAppDisconnectReason(
  reason?: string | null,
  status?: WhatsAppDisconnectStatus | null,
): string | null {
  const cleaned = reason ? stripStatusCodePrefix(reason) : ""
  if (cleaned) {
    const matched = DISCONNECT_REASON_RULES.find((rule) => rule.match.test(cleaned))
    if (matched) return matched.copy
    return FALLBACK_DISCONNECT_COPY
  }

  if (status === "qrcode_timeout") {
    return "O tempo do QR Code expirou antes da leitura."
  }
  if (status === "logged_out") {
    return "O WhatsApp foi desconectado no celular ou em outro aparelho conectado."
  }
  if (status === "disconnected") {
    return FALLBACK_DISCONNECT_COPY
  }

  return null
}
