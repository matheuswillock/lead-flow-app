"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { toast } from "sonner"
import { useTeamContext } from "@/app/context/TeamContext"
import { useWhatsAppStudioRealtime } from "@/hooks/useWhatsAppStudioRealtime"
import { API_CLIENT_BASE } from "@/lib/route-map"
import type { WhatsAppStudioRealtimeEvent } from "@/lib/whatsapp-studio/realtime-topic"

interface UseWhatsAppUnreadCountOptions {
  enabled?: boolean
}

export function useWhatsAppUnreadCount(options?: UseWhatsAppUnreadCountOptions) {
  const { activeTeamId } = useTeamContext()
  const pathname = usePathname()
  const [unreadMessages, setUnreadMessages] = useState(0)
  const prevUnreadRef = useRef<number | null>(null)
  const loadRef = useRef<(() => Promise<void>) | null>(null)
  const enabled = Boolean(options?.enabled && activeTeamId)

  useEffect(() => {
    if (!enabled || !activeTeamId) {
      prevUnreadRef.current = null
      setUnreadMessages(0)
      return
    }

    let cancelled = false

    const load = async () => {
      try {
        const response = await fetch(
          `${API_CLIENT_BASE}/teams/${encodeURIComponent(activeTeamId)}/whatsapp-studio/conversations?limit=50`,
          { cache: "no-store" },
        )
        if (!response.ok) return
        const data = (await response.json().catch(() => null)) as {
          isValid?: boolean
          result?: { conversations?: Array<{ unreadCount?: number }> }
        } | null
        if (!cancelled && data?.isValid && Array.isArray(data.result?.conversations)) {
          const total = data.result.conversations.reduce(
            (sum, item) => sum + (item.unreadCount ?? 0),
            0,
          )
          const previous = prevUnreadRef.current
          prevUnreadRef.current = total
          setUnreadMessages(total)

          if (previous !== null && total > previous && !pathname?.includes("/whatsapp")) {
            const diff = total - previous
            toast.info(
              diff === 1
                ? "Nova mensagem recebida no WhatsApp Studio"
                : `${diff} novas mensagens recebidas no WhatsApp Studio`,
            )
          }
        }
      } catch {
        // Silencioso para não poluir navegação
      }
    }

    const onUnreadChanged = () => {
      void load()
    }

    loadRef.current = load
    void load()
    window.addEventListener("whatsapp-studio:unread-changed", onUnreadChanged)
    const timer = setInterval(() => {
      void load()
    }, 45_000)

    return () => {
      cancelled = true
      loadRef.current = null
      window.removeEventListener("whatsapp-studio:unread-changed", onUnreadChanged)
      clearInterval(timer)
    }
  }, [enabled, activeTeamId, pathname])

  const handleRealtimeEvent = useCallback((event: WhatsAppStudioRealtimeEvent) => {
    if (event.type === "message") {
      void loadRef.current?.()
    }
  }, [])

  useWhatsAppStudioRealtime({
    enabled,
    teamId: activeTeamId ?? null,
    onEvent: handleRealtimeEvent,
  })

  return { unreadMessages }
}
