import type { WhatsAppMessage } from "../context/WhatsAppStudioTypes"

// Janela do WhatsApp para editar uma mensagem de texto enviada pelo time.
export const EDIT_WINDOW_MS = 15 * 60 * 1000
export const EDIT_WINDOW_HINT = "Só é possível editar até 15 minutos após o envio"

export function canEditMessage(message: WhatsAppMessage, now: number = Date.now()): boolean {
  if (message.direction !== "outbound" || message.type !== "text") return false
  if (message.deletedAt) return false
  const sentAt = new Date(message.timestamp).getTime()
  if (Number.isNaN(sentAt)) return false
  return now - sentAt <= EDIT_WINDOW_MS
}

export function formatMessageTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

export function getMessageDayKey(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function formatMessageDayLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""

  const targetDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diffDays = Math.round((today.getTime() - targetDay.getTime()) / (24 * 60 * 60 * 1000))

  if (diffDays === 0) return "Hoje"
  if (diffDays === 1) return "Ontem"

  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
}

export function formatMessageDateTime(iso: string | null): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function getInitials(name: string | null | undefined, fallback: string): string {
  const source = name?.trim() || fallback
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export function getFirstName(name: string | null | undefined): string {
  return name?.trim().split(/\s+/)[0] ?? ""
}

export function getMessagePreview(message: Pick<WhatsAppMessage, "type" | "content" | "deletedAt">): string {
  if (message.deletedAt) return "Mensagem apagada"
  if (message.content) return message.content
  return `[${message.type === "text" ? "mensagem" : message.type}]`
}

export function hasVisibleMessageBubble(
  message: Pick<WhatsAppMessage, "type" | "content" | "quoted" | "deletedAt">,
): boolean {
  const hasDapiAudioPlaceholder =
    message.type === "audio" && message.content?.trim().toLowerCase() === "audio message"
  return Boolean(message.deletedAt || message.quoted || (message.content && !hasDapiAudioPlaceholder))
}

// Mídia só é exibida ou baixada com esquemas http(s); impede javascript: e data: vindos do payload.
export function isSafeMediaUrl(url: string | null | undefined): url is string {
  if (!url) return false
  try {
    const { protocol } = new URL(url)
    return protocol === "https:" || protocol === "http:"
  } catch {
    return false
  }
}
