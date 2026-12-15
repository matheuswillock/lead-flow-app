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

export function getWhatsAppStudioChannelTopic(teamId: string): string {
  return `whatsapp-studio:team:${teamId}`
}
