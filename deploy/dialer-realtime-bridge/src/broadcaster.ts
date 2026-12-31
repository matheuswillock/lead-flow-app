import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { BridgeRealtimeEvent } from "./event-mapper.js"

export interface IBridgeBroadcaster {
  publish(topics: string[], event: BridgeRealtimeEvent): Promise<void>
}

export class SupabaseBridgeBroadcaster implements IBridgeBroadcaster {
  private readonly supabase: SupabaseClient

  constructor(supabaseUrl: string, serviceRoleKey: string) {
    this.supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  }

  async publish(topics: string[], event: BridgeRealtimeEvent): Promise<void> {
    await Promise.all(
      topics.map(async (topic) => {
        const channel = this.supabase.channel(topic)
        try {
          const result = await channel.httpSend(event.type, event)
          if (!result.success) {
            console.warn("[bridge/broadcaster] failed", {
              topic,
              type: event.type,
              status: result.status,
            })
          }
        } catch (error) {
          console.warn("[bridge/broadcaster] error", {
            topic,
            type: event.type,
            error: error instanceof Error ? error.message : String(error),
          })
        } finally {
          await this.supabase.removeChannel(channel).catch(() => null)
        }
      }),
    )
  }
}
