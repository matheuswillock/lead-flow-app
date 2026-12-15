"use client"

import Link from "next/link"
import { ArrowLeft, ExternalLink, Link2, Users } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import ButtonCopy from "@/components/smoothui/button-copy"
import SmoothButton from "@/components/smoothui/smooth-button"
import { cn } from "@/lib/utils"
import type {
  WhatsAppConversation,
  WhatsAppTeamTag,
} from "../context/WhatsAppStudioTypes"
import type { AssignConversationPayload } from "../services/IWhatsAppStudioService"
import type { LeadStatusBadgeMeta } from "./leadStatusBadge"
import { WhatsAppLeadTagsControl } from "./WhatsAppLeadTagsControl"
import { WhatsAppOwnerBadges } from "./WhatsAppOwnerBadges"
import { getInitials } from "./whatsAppMessageRules"
import { UserPlus } from "lucide-react"

interface WhatsAppChatThreadHeaderProps {
  supabaseId: string
  conversation: WhatsAppConversation
  title: string
  statusMeta: LeadStatusBadgeMeta | null
  onBackMobile: () => void
  onOpenLinkLead: () => void
  onOpenAssign: () => void
  onAssignConversation: (payload: AssignConversationPayload) => Promise<void>
  onLoadTeamTags: () => Promise<WhatsAppTeamTag[]>
  onAddLeadTag: (tag: WhatsAppTeamTag) => Promise<boolean>
  onRemoveLeadTag: (tagId: string) => Promise<boolean>
}

export function WhatsAppChatThreadHeader({
  supabaseId,
  conversation,
  title,
  statusMeta,
  onBackMobile,
  onOpenLinkLead,
  onOpenAssign,
  onAssignConversation,
  onLoadTeamTags,
  onAddLeadTag,
  onRemoveLeadTag,
}: WhatsAppChatThreadHeaderProps) {
  return (
    <header className="flex flex-col gap-2 border-b px-3 py-3 md:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onBackMobile}
            aria-label="Voltar para lista"
            className="min-h-11 min-w-11 md:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>

          <Avatar size="lg" className="shrink-0">
            {conversation.contactAvatarUrl ? (
              <AvatarImage src={conversation.contactAvatarUrl} alt={title} />
            ) : null}
            <AvatarFallback className="text-xs font-semibold">
              {getInitials(title, conversation.contactPhone)}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-heading text-sm font-semibold md:text-base">{title}</h2>
              {conversation.lead && statusMeta ? (
                <Badge
                  variant="outline"
                  className={cn("h-5 px-2 text-[11px] font-medium", statusMeta.className)}
                >
                  {statusMeta.label}
                </Badge>
              ) : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="tabular-nums">+{conversation.contactPhone}</span>
              <ButtonCopy
                size="compact"
                label="Copiar telefone"
                onCopy={() => navigator.clipboard.writeText(`+${conversation.contactPhone}`)}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {conversation.lead ? (
            <>
              <Button type="button" variant="outline" size="sm" asChild className="min-h-11 gap-1.5">
                <Link href={`/${supabaseId}/board?leadId=${conversation.lead.id}`}>
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir lead
                </Link>
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={onOpenLinkLead} className="min-h-11 gap-1.5">
                <Link2 className="h-3.5 w-3.5" />
                Trocar lead
              </Button>
            </>
          ) : (
            <SmoothButton type="button" onClick={onOpenLinkLead} className="min-h-11 gap-1.5">
              <UserPlus className="h-4 w-4" />
              Atrelar lead
            </SmoothButton>
          )}

          <Button type="button" variant="outline" size="sm" onClick={onOpenAssign} className="min-h-11 gap-1.5">
            <Users className="h-3.5 w-3.5" />
            Atribuir
          </Button>
        </div>
      </div>

      <WhatsAppOwnerBadges
        conversation={conversation}
        onOpenAssign={onOpenAssign}
        onRemoveOwner={(payload) => void onAssignConversation(payload)}
      />

      {conversation.lead ? (
        <WhatsAppLeadTagsControl
          leadTags={conversation.lead.tags}
          onLoadTeamTags={onLoadTeamTags}
          onAddTag={onAddLeadTag}
          onRemoveTag={onRemoveLeadTag}
        />
      ) : null}
    </header>
  )
}
