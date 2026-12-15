export type WhatsAppStudioRealtimeEvent =
  | {
      type: "message"
      conversationId: string
      direction: "inbound" | "outbound"
    }
  | {
      type: "message_status"
      status: "delivered" | "read"
    }
  | {
      type: "connection"
      status: string
    }
  | {
      // Mensagem editada ou apagada: recarrega a conversa aberta, sem precisar de conversationId.
      type: "message_changed"
    }

export function getWhatsAppStudioChannelTopic(teamId: string): string {
  return `whatsapp-studio:team:${teamId}`
}
