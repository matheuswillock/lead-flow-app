import { createSupabaseAdmin } from "@/lib/supabase/server"
import {
  getDialerAgentChannelTopic,
  getDialerTeamLiveChannelTopic,
  type DialerRealtimeEvent,
} from "./realtime-topic"

export type { DialerRealtimeEvent, DialerRealtimeEventType } from "./realtime-topic"
export { getDialerAgentChannelTopic, getDialerTeamLiveChannelTopic } from "./realtime-topic"

export async function broadcastDialerEvent(
  topic: string,
  event: DialerRealtimeEvent,
): Promise<void> {
  const supabase = createSupabaseAdmin()
  if (!supabase || !topic) return

  const channel = supabase.channel(topic)
  try {
    const result = await channel.httpSend(event.type, event)
    if (!result.success) {
      console.warn("[dialer/realtime] broadcast failed", {
        topic,
        type: event.type,
        status: result.status,
      })
    }
  } catch (error) {
    console.warn("[dialer/realtime] broadcast error", {
      topic,
      type: event.type,
      error: error instanceof Error ? error.message : String(error),
    })
  } finally {
    await supabase.removeChannel(channel).catch(() => null)
  }
}

export async function broadcastDialerEventToTargets(event: DialerRealtimeEvent): Promise<void> {
  const topics = [getDialerTeamLiveChannelTopic(event.teamId)]
  if (typeof event.externalAgentId === "number" && event.externalAgentId > 0) {
    topics.push(getDialerAgentChannelTopic(event.teamId, event.externalAgentId))
  }
  await Promise.all(topics.map((topic) => broadcastDialerEvent(topic, event)))
}
