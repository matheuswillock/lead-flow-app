/** Janela em que o WhatsApp aceita editar uma mensagem enviada. */
export const WHATSAPP_EDIT_WINDOW_MS = 15 * 60 * 1000

export interface WhatsAppMessageForAction {
  direction: "inbound" | "outbound"
  type: string
  sentByProfileId: string | null
  deletedAt: Date | null
  timestamp: Date
}

export type WhatsAppMessageActionDenial =
  | "not_outbound"
  | "already_deleted"
  | "not_text"
  | "not_author"
  | "edit_window_expired"
  | "not_allowed_to_delete"

export type WhatsAppMessageActionResult =
  | { allowed: true }
  | { allowed: false; reason: WhatsAppMessageActionDenial }

/** Só o autor edita, texto, enviado há até 15 min e ainda não apagado. */
export function checkEditWhatsAppMessage(
  message: WhatsAppMessageForAction,
  actorProfileId: string,
  now: Date,
): WhatsAppMessageActionResult {
  if (message.direction !== "outbound") return { allowed: false, reason: "not_outbound" }
  if (message.deletedAt) return { allowed: false, reason: "already_deleted" }
  if (message.type !== "text") return { allowed: false, reason: "not_text" }
  if (message.sentByProfileId !== actorProfileId) return { allowed: false, reason: "not_author" }
  if (now.getTime() - message.timestamp.getTime() > WHATSAPP_EDIT_WINDOW_MS) {
    return { allowed: false, reason: "edit_window_expired" }
  }
  return { allowed: true }
}

/**
 * Apagar para todos: o autor, ou manager/master (que moderam o time).
 * Mensagens recebidas não podem ser apagadas pelo Corretor Studio.
 */
export function checkDeleteWhatsAppMessage(
  message: WhatsAppMessageForAction,
  actor: { profileId: string; isMaster: boolean; role: string },
): WhatsAppMessageActionResult {
  if (message.direction !== "outbound") return { allowed: false, reason: "not_outbound" }
  if (message.deletedAt) return { allowed: false, reason: "already_deleted" }
  const isAuthor = message.sentByProfileId === actor.profileId
  const isModerator = actor.isMaster || actor.role === "manager"
  if (!isAuthor && !isModerator) return { allowed: false, reason: "not_allowed_to_delete" }
  return { allowed: true }
}
