"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { MessageCircle } from "lucide-react"
import { AvatarFallback, AvatarImage, Avatar } from "@/components/ui/avatar"
import { Badge } from "@/components/reui/badge"
import { GlowHoverCard } from "@/components/smoothui/glow-hover-card"
import SmoothButton from "@/components/smoothui/smooth-button"
import { whatsAppStudioService } from "@/app/[supabaseId]/whatsapp/features/services/WhatsAppStudioService"
import type { WhatsAppConversation } from "@/app/[supabaseId]/whatsapp/features/context/WhatsAppStudioTypes"
import { getLeadStatusBadgeMeta } from "@/app/[supabaseId]/whatsapp/features/components/leadStatusBadge"
import { cn } from "@/lib/utils"

interface LeadWhatsAppCardProps {
  leadId: string
  supabaseId: string
  teamId: string
  enabled?: boolean
}

export function LeadWhatsAppCard({
  leadId,
  supabaseId,
  teamId,
  enabled = true,
}: LeadWhatsAppCardProps) {
  const [conversation, setConversation] = useState<WhatsAppConversation | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (!enabled || !teamId || !leadId) return
    let cancelled = false
    setIsLoading(true)

    void whatsAppStudioService
      .listConversations(teamId, { leadId, limit: 1 })
      .then((result) => {
        if (!cancelled) {
          setConversation(result.conversations[0] ?? null)
        }
      })
      .catch(() => {
        if (!cancelled) setConversation(null)
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [enabled, teamId, leadId])

  if (!enabled) return null

  const title = conversation?.contactName || conversation?.lead?.name || "WhatsApp Studio"
  const statusMeta = conversation?.lead ? getLeadStatusBadgeMeta(conversation.lead.status) : null

  return (
    <GlowHoverCard className="rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar size="default" className="shrink-0">
            {conversation?.contactAvatarUrl ? (
              <AvatarImage src={conversation.contactAvatarUrl} alt={title} />
            ) : null}
            <AvatarFallback className="bg-primary/10 text-primary">
              <MessageCircle className="h-4 w-4" />
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-sm font-semibold">WhatsApp Studio</p>
              <Badge variant="secondary" className="text-[11px]">
                Beta
              </Badge>
              {statusMeta ? (
                <Badge
                  variant="outline"
                  className={cn("text-[11px]", statusMeta.className)}
                >
                  {statusMeta.label}
                </Badge>
              ) : null}
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {isLoading
                ? "Buscando conversa vinculada..."
                : conversation
                  ? conversation.lastMessagePreview || `+${conversation.contactPhone}`
                  : "Nenhuma conversa iniciada para este lead ainda."}
            </p>
          </div>
        </div>

        <SmoothButton type="button" size="sm" asChild className="shrink-0 max-lg:min-h-11">
          <Link
            href={
              conversation
                ? `/${supabaseId}/whatsapp?conversationId=${encodeURIComponent(conversation.id)}`
                : `/${supabaseId}/whatsapp?leadId=${encodeURIComponent(leadId)}`
            }
          >
            {conversation ? "Abrir conversa" : "Iniciar conversa no WhatsApp"}
          </Link>
        </SmoothButton>
      </div>
    </GlowHoverCard>
  )
}
