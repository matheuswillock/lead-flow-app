"use client"

import { useEffect, useRef } from "react"
import { createSupabaseBrowser } from "@/lib/supabase/browser"
import { shouldSkipRealtimeSubscribe } from "@/lib/supabase/realtime-guard"
import {
  getWhatsAppStudioChannelTopic,
  type WhatsAppStudioRealtimeEvent,
} from "@/lib/whatsapp-studio/realtime-topic"

interface UseWhatsAppStudioRealtimeParams {
  enabled: boolean
  teamId: string | null
  onEvent: (event: WhatsAppStudioRealtimeEvent) => void
}

export function useWhatsAppStudioRealtime({
  enabled,
  teamId,
  onEvent,
}: UseWhatsAppStudioRealtimeParams) {
  const onEventRef = useRef(onEvent)

  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])

  useEffect(() => {
    if (!enabled || !teamId) return
    if (shouldSkipRealtimeSubscribe()) return

    const supabase = createSupabaseBrowser()
    if (!supabase) return

    let cancelled = false
    const channel = supabase.channel(getWhatsAppStudioChannelTopic(teamId))

    const handleBroadcast = (raw: { payload?: unknown }) => {
      if (cancelled || !raw?.payload || typeof raw.payload !== "object") return
      onEventRef.current(raw.payload as WhatsAppStudioRealtimeEvent)
    }

    channel
      .on("broadcast", { event: "message" }, handleBroadcast)
      .on("broadcast", { event: "message_status" }, handleBroadcast)
      .on("broadcast", { event: "connection" }, handleBroadcast)
      .subscribe()

    return () => {
      cancelled = true
      void supabase.removeChannel(channel)
    }
  }, [enabled, teamId])
}
