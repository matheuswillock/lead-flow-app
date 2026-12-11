"use client"

import { MessageCircle, Plus, Search, UserCheck } from "lucide-react"
import { AvatarFallback, AvatarImage, AvatarRoot } from "@/components/smoothui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import FloatInput from "@/components/smoothui/float-input"
import SmoothButton from "@/components/smoothui/smooth-button"
import ScrollArea from "@/components/smoothui/scroll-area"
import CountBadge from "@/components/smoothui/count-badge"
import ContentSkeleton from "@/components/smoothui/content-skeleton"
import { cn } from "@/lib/utils"
import type { WhatsAppConversation } from "../context/WhatsAppStudioTypes"
import { getLeadStatusBadgeMeta } from "./leadStatusBadge"

interface WhatsAppConversationListProps {
  conversations: WhatsAppConversation[]
  selectedConversationId: string | null
  searchQuery: string
  isLoading: boolean
  onSearchChange: (value: string) => void
  onSelectConversation: (conversationId: string) => void
  onOpenNewConversation: () => void
}

function getInitials(name: string | null | undefined, phone: string): string {
  const source = name?.trim() || phone
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

function formatTime(iso: string | null): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

export function WhatsAppConversationList({
  conversations,
  selectedConversationId,
  searchQuery,
  isLoading,
  onSearchChange,
  onSelectConversation,
  onOpenNewConversation,
}: WhatsAppConversationListProps) {
  return (
    <aside className="flex h-full w-full flex-col md:w-[340px] md:shrink-0 md:border-r">
      <div className="flex flex-col gap-3 p-3">
        <FloatInput
          label="Buscar nome, telefone ou lead"
          value={searchQuery}
          onChange={onSearchChange}
          icon={<Search className="h-4 w-4 text-muted-foreground" />}
        />
        <SmoothButton
          type="button"
          onClick={onOpenNewConversation}
          className="min-h-11 w-full justify-center gap-2"
        >
          <Plus className="h-4 w-4" />
          Nova conversa
        </SmoothButton>
      </div>

      <ScrollArea className="flex-1">
        {isLoading && conversations.length === 0 ? (
          <div className="space-y-3 p-3">
            {[1, 2, 3, 4].map((item) => (
              <ContentSkeleton key={item} loading className="h-16 w-full rounded-xl" />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <Empty className="px-4 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon" className="bg-primary/10 text-primary">
                <MessageCircle />
              </EmptyMedia>
              <EmptyTitle>
                {searchQuery.trim() ? "Nenhuma conversa encontrada" : "Nenhuma conversa ainda"}
              </EmptyTitle>
              <EmptyDescription>
                {searchQuery.trim()
                  ? "Tente outro nome, telefone ou lead."
                  : "Inicie uma conversa ou aguarde mensagens no número do time."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="divide-y">
            {conversations.map((conversation) => {
              const isSelected = conversation.id === selectedConversationId
              const title =
                conversation.lead?.name ||
                conversation.contactName ||
                `+${conversation.contactPhone}`
              const statusMeta = conversation.lead
                ? getLeadStatusBadgeMeta(conversation.lead.status)
                : null
              const ownerLabel = conversation.sdr?.fullName
                ? `SDR: ${conversation.sdr.fullName.split(" ")[0]}`
                : conversation.closer?.fullName
                  ? `Closer: ${conversation.closer.fullName.split(" ")[0]}`
                  : "Sem dono"

              return (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => onSelectConversation(conversation.id)}
                  className={cn(
                    "flex min-h-11 w-full items-start gap-3 px-3 py-3 text-left transition-colors hover:bg-muted/50",
                    isSelected && "bg-primary/5",
                  )}
                >
                  <CountBadge
                    count={conversation.unreadCount}
                    showZero={false}
                    variant="count"
                    position="top-right"
                  >
                    <AvatarRoot className="h-10 w-10 shrink-0 border">
                      {conversation.contactAvatarUrl ? (
                        <AvatarImage src={conversation.contactAvatarUrl} alt={title} />
                      ) : null}
                      <AvatarFallback className="text-xs font-semibold">
                        {getInitials(title, conversation.contactPhone)}
                      </AvatarFallback>
                    </AvatarRoot>
                  </CountBadge>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-foreground">{title}</p>
                      <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                        {formatTime(conversation.lastMessageAt)}
                      </span>
                    </div>

                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {conversation.lastMessagePreview || `+${conversation.contactPhone}`}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {conversation.lead && statusMeta ? (
                        <Badge
                          variant="outline"
                          className={cn("h-5 px-1.5 text-[11px] font-medium", statusMeta.className)}
                        >
                          {statusMeta.label}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="h-5 px-1.5 text-[11px] text-muted-foreground">
                          Sem lead
                        </Badge>
                      )}

                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <UserCheck className="h-3 w-3" />
                        {ownerLabel}
                      </span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </ScrollArea>
    </aside>
  )
}
