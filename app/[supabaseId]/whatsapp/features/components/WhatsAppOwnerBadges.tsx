"use client"

import { X } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { WhatsAppConversation, WhatsAppConversationAssignee } from "../context/WhatsAppStudioTypes"
import type { AssignConversationPayload } from "../services/IWhatsAppStudioService"
import { getFirstName, getInitials } from "./whatsAppMessageRules"

export type WhatsAppOwnerRole = "responsible" | "sdr" | "closer"

const OWNER_LABELS: Record<WhatsAppOwnerRole, string> = {
  responsible: "Responsável",
  sdr: "SDR",
  closer: "Closer",
}

// Chave do campo no payload de atribuição; null remove o dono.
const OWNER_PAYLOAD_KEYS: Record<WhatsAppOwnerRole, "responsibleProfileId" | "sdrProfileId" | "closerProfileId"> = {
  responsible: "responsibleProfileId",
  sdr: "sdrProfileId",
  closer: "closerProfileId",
}

interface WhatsAppOwnerBadgesProps {
  conversation: WhatsAppConversation
  onOpenAssign: () => void
  onRemoveOwner: (payload: AssignConversationPayload) => void
}

function OwnerChip({
  role,
  assignee,
  onOpen,
  onRemove,
}: {
  role: WhatsAppOwnerRole
  assignee: WhatsAppConversationAssignee
  onOpen: () => void
  onRemove: () => void
}) {
  const name = assignee.fullName ?? "Sem nome"
  return (
    <Badge variant="outline" size="lg" radius="full" className="h-7 gap-1 ps-0.5 pe-0.5">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-7 items-center gap-1.5 rounded-full px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`${OWNER_LABELS[role]}: ${name}. Alterar atribuição`}
      >
        <Avatar className="size-5">
          {assignee.profileIconUrl ? <AvatarImage src={assignee.profileIconUrl} alt="" /> : null}
          <AvatarFallback className="text-[11px]">{getInitials(assignee.fullName, "?")}</AvatarFallback>
        </Avatar>
        <span className="text-xs">
          <span className="text-muted-foreground">{OWNER_LABELS[role]}: </span>
          {getFirstName(assignee.fullName) || "Sem nome"}
        </span>
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Remover ${OWNER_LABELS[role].toLowerCase()} ${name}`}
        onClick={onRemove}
        className="size-5 rounded-full"
      >
        <X aria-hidden="true" className="size-3" />
      </Button>
    </Badge>
  )
}

export function WhatsAppOwnerBadges({ conversation, onOpenAssign, onRemoveOwner }: WhatsAppOwnerBadgesProps) {
  const owners: Array<[WhatsAppOwnerRole, WhatsAppConversationAssignee | null]> = [
    ["responsible", conversation.responsible],
    ["sdr", conversation.sdr],
    ["closer", conversation.closer],
  ]

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {owners.map(([role, assignee]) =>
        assignee ? (
          <OwnerChip
            key={role}
            role={role}
            assignee={assignee}
            onOpen={onOpenAssign}
            onRemove={() => onRemoveOwner({ [OWNER_PAYLOAD_KEYS[role]]: null } as AssignConversationPayload)}
          />
        ) : (
          <button
            key={role}
            type="button"
            onClick={onOpenAssign}
            className={cn(
              "min-h-7 rounded-full px-2 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
            )}
          >
            {OWNER_LABELS[role]}: Sem atribuição
          </button>
        ),
      )}
    </div>
  )
}
