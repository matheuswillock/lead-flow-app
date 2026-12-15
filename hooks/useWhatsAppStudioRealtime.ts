"use client"

import { useEffect, useRef } from "react"
import { API_CLIENT_BASE } from "@/lib/route-map"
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
    if (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.includes("placeholder")) return

    const supabase = createSupabaseBrowser()
    if (!supabase) return

    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | null = null

    const handleBroadcast = (raw: { payload?: unknown }) => {
      if (cancelled || !raw?.payload || typeof raw.payload !== "object") return
      onEventRef.current(raw.payload as WhatsAppStudioRealtimeEvent)
    }

    const init = async () => {
      let accessToken: string | null = null
      try {
        const sessionResult = await supabase.auth.getSession()
        accessToken = sessionResult.data.session?.access_token ?? null
      } catch {
        accessToken = null
      }

      if (!accessToken) {
        try {
          const response = await fetch(`${API_CLIENT_BASE}/realtime/auth-token`, {
            method: "GET",
            cache: "no-store",
          })
          if (response.ok) {
            const data = (await response.json().catch(() => null)) as {
              result?: { accessToken?: string }
            } | null
            accessToken = data?.result?.accessToken ?? null
          }
        } catch {
          accessToken = null
        }
      }

      if (cancelled || !accessToken) return

      await supabase.realtime.setAuth(accessToken)
      if (cancelled) return

      channel = supabase.channel(getWhatsAppStudioChannelTopic(teamId))
      channel
        .on("broadcast", { event: "message" }, handleBroadcast)
        .on("broadcast", { event: "message_status" }, handleBroadcast)
        .on("broadcast", { event: "connection" }, handleBroadcast)
        .subscribe()
    }

    void init()

    return () => {
      cancelled = true
      if (channel) {
        void supabase.removeChannel(channel)
      }
    }
  }, [enabled, teamId])
}
