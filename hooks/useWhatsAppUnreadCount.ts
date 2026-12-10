"use client"

import { useEffect, useState } from "react"
import { useTeamContext } from "@/app/context/TeamContext"
import { API_CLIENT_BASE } from "@/lib/route-map"

interface UseWhatsAppUnreadCountOptions {
  enabled?: boolean
}

export function useWhatsAppUnreadCount(options?: UseWhatsAppUnreadCountOptions) {
  const { activeTeamId } = useTeamContext()
  const [unreadMessages, setUnreadMessages] = useState(0)
  const enabled = Boolean(options?.enabled && activeTeamId)

  useEffect(() => {
    if (!enabled || !activeTeamId) {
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
          setUnreadMessages(total)
        }
      } catch {
        // Silencioso para não poluir navegação
      }
    }

    void load()
    const timer = setInterval(() => {
      void load()
    }, 30_000)

    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [enabled, activeTeamId])

  return { unreadMessages }
}
