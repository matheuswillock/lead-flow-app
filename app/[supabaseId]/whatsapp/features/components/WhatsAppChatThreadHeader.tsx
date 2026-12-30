"use client"

import { ArrowLeft, ChevronDown, ExternalLink, MoreHorizontal, UserPlus } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/reui/avatar"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"
import ButtonCopy from "@/components/smoothui/button-copy"
import SmoothButton from "@/components/smoothui/smooth-button"
import { cn } from "@/lib/utils"
import { useWhatsAppStudioContext } from "../context/WhatsAppStudioContext"
import type {
  WhatsAppConversation,
  WhatsAppContactProfile,
  WhatsAppConversationAssignee,
  WhatsAppConversationLinkedLead,
  WhatsAppTeamTag,
} from "../context/WhatsAppStudioTypes"
import type { AssignConversationPayload } from "../services/IWhatsAppStudioService"
import { getLeadStatusBadgeMeta, type LeadStatusBadgeMeta } from "./leadStatusBadge"
import { WhatsAppLeadTagsControl } from "./WhatsAppLeadTagsControl"
import { WhatsAppContactProfileSheet } from "./WhatsAppContactProfileSheet"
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

// Lista todos os leads vinculados (id e status de cada um); abre o dialog do Lead na própria tela.
function OpenLeadControl({
  leads,
  primaryLeadId,
  onOpenLead,
}: {
  leads: WhatsAppConversationLinkedLead[]
  primaryLeadId: string | null
  onOpenLead: (leadId: string) => void
}) {
  if (leads.length === 1) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 gap-1.5"
        onClick={() => onOpenLead(leads[0].id)}
      >
        <ExternalLink className="h-3.5 w-3.5" />
        Abrir lead
      </Button>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="min-h-11 gap-1.5">
          <ExternalLink className="h-3.5 w-3.5" />
          Abrir lead
          <span className="tabular-nums">({leads.length})</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-64">
        {leads.map((lead) => {
          const statusMeta = getLeadStatusBadgeMeta(lead.status)
          return (
            <DropdownMenuItem
              key={lead.id}
              onSelect={() => onOpenLead(lead.id)}
              className="flex items-center gap-2"
            >
              <span className="min-w-0 flex-1 truncate">{lead.name}</span>
              {lead.id === primaryLeadId ? (
                <span className="text-xs text-muted-foreground">Principal</span>
              ) : null}
              <Badge variant="outline" className={cn("h-5 text-[11px]", statusMeta.className)}>
                {statusMeta.label}
              </Badge>
              <span className="font-mono text-[11px] text-muted-foreground">#{lead.id.slice(0, 8)}</span>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface WhatsAppChatThreadHeaderProps {
  conversation: WhatsAppConversation
  title: string
  statusMeta: LeadStatusBadgeMeta | null
  onBackMobile: () => void
  onOpenLead: (leadId: string) => void
  onOpenLinkLead: () => void
  onUnlinkLead: (leadId: string) => Promise<void>
  onAssignConversation: (payload: AssignConversationPayload) => Promise<void>
  onLoadTeamTags: () => Promise<WhatsAppTeamTag[]>
  onAddLeadTag: (tag: WhatsAppTeamTag) => Promise<boolean>
  onRemoveLeadTag: (tagId: string) => Promise<boolean>
  onLoadContactProfile: (conversationId: string) => Promise<WhatsAppContactProfile>
}

export function WhatsAppChatThreadHeader({
  conversation,
  title,
  statusMeta,
  onBackMobile,
  onOpenLead,
  onOpenLinkLead,
  onUnlinkLead,
  onAssignConversation,
  onLoadTeamTags,
  onAddLeadTag,
  onRemoveLeadTag,
  onLoadContactProfile,
}: WhatsAppChatThreadHeaderProps) {
  const { currentUser, members } = useWhatsAppStudioContext()

  const access: WhatsAppOwnerAccess = {
    isMaster: Boolean(currentUser?.isMaster),
    role: currentUser?.role ?? "",
    profileId: currentUser?.id ?? null,
    functions: members.find((member) => member.profileId === currentUser?.id)?.functions ?? [],
  }
  const isUnowned = conversation.sdrProfileId === null && conversation.closerProfileId === null
  const linkedLeads = conversation.leads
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
          <WhatsAppContactProfileSheet
            key={conversation.id}
            conversationId={conversation.id}
            title={title}
            phone={conversation.contactPhone}
            currentAvatar={conversation.contactAvatarUrl}
            onLoad={onLoadContactProfile}
          />
          {linkedLeads.length > 0 ? (
            <>
              <OpenLeadControl
                leads={linkedLeads}
                primaryLeadId={conversation.leadId}
                onOpenLead={onOpenLead}
              />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Gerenciar leads vinculados"
                    className="min-h-11 min-w-11"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={onOpenLinkLead}>Atrelar outro lead</DropdownMenuItem>
                  {linkedLeads.map((lead) => (
                    <DropdownMenuItem
                      key={lead.id}
                      className="text-destructive"
                      onClick={() => void onUnlinkLead(lead.id)}
                    >
                      Remover vínculo de {lead.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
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
