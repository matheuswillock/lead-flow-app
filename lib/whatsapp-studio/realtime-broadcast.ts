import { createSupabaseAdmin } from "@/lib/supabase/server"
import {
  getWhatsAppStudioChannelTopic,
  type WhatsAppStudioRealtimeEvent,
} from "./realtime-topic"

export type { WhatsAppStudioRealtimeEvent } from "./realtime-topic"
export { getWhatsAppStudioChannelTopic } from "./realtime-topic"

/**
 * Envia um sinal leve via Supabase Realtime Broadcast (REST HTTP) sem trafegar conteúdo
 * sensível. O cliente conectado recebe em < 1s e sincroniza via API autenticada.
 */
export async function broadcastWhatsAppStudioEvent(
  teamId: string,
  event: WhatsAppStudioRealtimeEvent,
): Promise<void> {
  const supabase = createSupabaseAdmin()
  if (!supabase || !teamId) return

  const channel = supabase.channel(getWhatsAppStudioChannelTopic(teamId))
  try {
    const result = await channel.httpSend(event.type, event)
    if (!result.success) {
      console.warn("[whatsapp-studio/realtime] broadcast failed", {
        teamId,
        type: event.type,
        status: result.status,
      })
    }
  } catch (error) {
    console.warn("[whatsapp-studio/realtime] broadcast error", {
      teamId,
      type: event.type,
      error: error instanceof Error ? error.message : String(error),
    })
  } finally {
    await supabase.removeChannel(channel).catch(() => null)
  }
}
