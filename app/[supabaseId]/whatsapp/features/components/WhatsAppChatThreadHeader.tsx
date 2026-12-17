"use client"

import Link from "next/link"
import { ArrowLeft, ExternalLink, Link2, UserPlus } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import ButtonCopy from "@/components/smoothui/button-copy"
import SmoothButton from "@/components/smoothui/smooth-button"
import { cn } from "@/lib/utils"
import { useWhatsAppStudioContext } from "../context/WhatsAppStudioContext"
import type {
  WhatsAppConversation,
  WhatsAppConversationAssignee,
  WhatsAppTeamTag,
} from "../context/WhatsAppStudioTypes"
import type { AssignConversationPayload } from "../services/IWhatsAppStudioService"
import type { LeadStatusBadgeMeta } from "./leadStatusBadge"
import { WhatsAppLeadTagsControl } from "./WhatsAppLeadTagsControl"
import { WhatsAppOwnerCombobox, type WhatsAppOwnerOption } from "./WhatsAppOwnerCombobox"
import {
  resolveOwnerOptions,
  resolveOwnerPatch,
  resolveOwnerRoleAccess,
  type WhatsAppOwnerAccess,
  type WhatsAppOwnerRole,
} from "./whatsAppOwnerRules"
import { getInitials } from "./whatsAppMessageRules"

const OWNER_FIELDS: Array<[WhatsAppOwnerRole, string]> = [
  ["responsible", "Responsável"],
  ["sdr", "SDR"],
  ["closer", "Closer"],
]

function toOwnerOption(assignee: WhatsAppConversationAssignee | null): WhatsAppOwnerOption | null {
  if (!assignee) return null
  return { profileId: assignee.id, fullName: assignee.fullName, profileIconUrl: assignee.profileIconUrl }
}

interface WhatsAppChatThreadHeaderProps {
  supabaseId: string
  conversation: WhatsAppConversation
  title: string
  statusMeta: LeadStatusBadgeMeta | null
  onBackMobile: () => void
  onOpenLinkLead: () => void
  /** Legado: o modal de atribuição saiu do cabeçalho. Ainda repassado por WhatsAppChatThread. */
  onOpenAssign?: () => void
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
  onAssignConversation,
  onLoadTeamTags,
  onAddLeadTag,
  onRemoveLeadTag,
}: WhatsAppChatThreadHeaderProps) {
  const { currentUser, members } = useWhatsAppStudioContext()

  const access: WhatsAppOwnerAccess = {
    isMaster: Boolean(currentUser?.isMaster),
    role: currentUser?.role ?? "",
    profileId: currentUser?.id ?? null,
    functions: members.find((member) => member.profileId === currentUser?.id)?.functions ?? [],
  }
  const isUnowned = conversation.sdrProfileId === null && conversation.closerProfileId === null
  const currentResponsibleId = conversation.responsible?.id ?? null
  const assignees: Record<WhatsAppOwnerRole, WhatsAppConversationAssignee | null> = {
    responsible: conversation.responsible,
    sdr: conversation.sdr,
    closer: conversation.closer,
  }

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

        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {OWNER_FIELDS.map(([role, label]) => {
          const roleAccess = resolveOwnerRoleAccess(role, access, isUnowned)
          return (
            <WhatsAppOwnerCombobox
              key={role}
              label={label}
              value={toOwnerOption(assignees[role])}
              options={resolveOwnerOptions(role, roleAccess, members, access.profileId)}
              disabled={roleAccess === "none"}
              onChange={(profileId) =>
                void onAssignConversation(
                  resolveOwnerPatch(role, profileId, { responsibleProfileId: currentResponsibleId }),
                )
              }
            />
          )
        })}
      </div>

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
