"use client"

import * as React from "react"
import { MessageCircle, Plus, Search, UserCheck } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { AvatarMessageCount } from "@/components/avatar-message-count"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import type { FilterQuery } from "@/components/reui/filters/filters-types"
import { createFilterQuery } from "@/components/reui/filters/filters-query"
import FloatInput from "@/components/smoothui/float-input"
import SmoothButton from "@/components/smoothui/smooth-button"
import ScrollArea from "@/components/smoothui/scroll-area"
import ContentSkeleton from "@/components/smoothui/content-skeleton"
import { cn } from "@/lib/utils"
import {
  EMPTY_CONVERSATION_LIST_FILTERS,
  type ConversationListFilters,
  type ConversationListItem,
  type LeadTagOption,
  type TeamMemberOption,
} from "../context/WhatsAppStudioFilterTypes"
import { getLeadStatusBadgeMeta } from "./leadStatusBadge"
import {
  ConversationFilters,
  PersonAvatar,
  toConversationListFilters,
} from "./ConversationFilters"
import { TagsManagerSheet } from "./TagsManagerSheet"

const VISIBLE_TAG_LIMIT = 2

interface WhatsAppConversationListProps {
  conversations: ConversationListItem[]
  selectedConversationId: string | null
  searchQuery: string
  isLoading: boolean
  loadError: string | null
  hasActiveFilters: boolean
  tags: LeadTagOption[]
  members: TeamMemberOption[]
  onSearchChange: (value: string) => void
  onFiltersChange: (filters: ConversationListFilters) => void
  onSelectConversation: (conversationId: string) => void
  onOpenNewConversation: () => void
  onCreateTag: (name: string, color: string) => Promise<unknown>
  onUpdateTag: (tagId: string, name: string, color: string) => Promise<unknown>
  onDeleteTag: (tagId: string) => Promise<unknown>
  onRetry: () => void
}

function formatTime(iso: string | null): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

function tagChipStyle(hex: string): React.CSSProperties {
  return {
    backgroundColor: `color-mix(in srgb, ${hex} 16%, transparent)`,
    borderColor: `color-mix(in srgb, ${hex} 45%, transparent)`,
    color: `color-mix(in oklab, ${hex} var(--stage-foreground-mix), var(--foreground))`,
  }
}

function firstName(fullName: string | null | undefined): string | null {
  const trimmed = fullName?.trim()
  return trimmed ? trimmed.split(" ")[0] : null
}

export function WhatsAppConversationList({
  conversations,
  selectedConversationId,
  searchQuery,
  isLoading,
  loadError,
  hasActiveFilters,
  tags,
  members,
  onSearchChange,
  onFiltersChange,
  onSelectConversation,
  onOpenNewConversation,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
  onRetry,
}: WhatsAppConversationListProps) {
  const [query, setQuery] = React.useState<FilterQuery>(() => createFilterQuery())
  const [isTagsManagerOpen, setIsTagsManagerOpen] = React.useState(false)
  const openTagsManager = React.useCallback(() => setIsTagsManagerOpen(true), [])

  const handleFilterQueryChange = React.useCallback(
    (next: FilterQuery) => {
      setQuery(next)
      onFiltersChange(toConversationListFilters(next))
    },
    [onFiltersChange],
  )

  const handleClearFilters = React.useCallback(() => {
    setQuery(createFilterQuery())
    onFiltersChange(EMPTY_CONVERSATION_LIST_FILTERS)
  }, [onFiltersChange])

  const isFiltering = Boolean(searchQuery.trim()) || hasActiveFilters
  return (
    <aside className="flex h-full w-full flex-col md:w-[340px] md:shrink-0 md:border-r">
      <div className="flex flex-col gap-3 px-3 pb-3 pt-5">
        <FloatInput
          label="Buscar nome, telefone ou lead"
          value={searchQuery}
          onChange={onSearchChange}
          icon={<Search className="h-4 w-4 text-muted-foreground" />}
        />
        <ConversationFilters
          query={query}
          onQueryChange={handleFilterQueryChange}
          tags={tags}
          members={members}
          onManageTags={openTagsManager}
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
        {loadError ? (
          <div role="alert" className="mx-3 mt-3 flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <p className="text-sm text-foreground">{loadError}</p>
            <Button type="button" variant="outline" className="min-h-11 self-start" onClick={onRetry}>
              Tentar novamente
            </Button>
          </div>
        ) : null}
        {isLoading && conversations.length === 0 ? (
          <div className="space-y-3 p-3">
            {[1, 2, 3, 4].map((item) => (
              <ContentSkeleton key={item} loading className="h-16 w-full rounded-xl" />
            ))}
          </div>
        ) : conversations.length === 0 && loadError ? null : conversations.length === 0 ? (
          <Empty className="px-4 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon" className="bg-primary/10 text-primary">
                <MessageCircle />
              </EmptyMedia>
              <EmptyTitle>
                {isFiltering ? "Nenhuma conversa encontrada" : "Nenhuma conversa ainda"}
              </EmptyTitle>
              <EmptyDescription>
                {isFiltering
                  ? "Tente outro nome, telefone ou lead, ou limpe os filtros."
                  : "Inicie uma conversa ou aguarde mensagens no número do time."}
              </EmptyDescription>
            </EmptyHeader>
            {isFiltering ? (
              <Button type="button" variant="outline" onClick={handleClearFilters} className="min-h-11">
                Limpar filtros
              </Button>
            ) : null}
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
              const responsibleName = firstName(conversation.responsible?.fullName)
              const leadTags = conversation.lead?.tags ?? []
              const visibleTags = leadTags.slice(0, VISIBLE_TAG_LIMIT)
              const hiddenTagCount = leadTags.length - visibleTags.length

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
                  <Avatar size="lg" className="relative shrink-0">
                    {conversation.contactAvatarUrl ? (
                      <AvatarImage src={conversation.contactAvatarUrl} alt={title} />
                    ) : null}
                    <AvatarFallback className="text-xs font-semibold">
                      {getInitials(title, conversation.contactPhone)}
                    </AvatarFallback>
                    <AvatarMessageCount count={conversation.unreadCount} />
                  </Avatar>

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

                      <span className="inline-flex min-w-0 max-w-full items-center gap-1 text-[11px] text-muted-foreground">
                        {conversation.responsible ? (
                          <PersonAvatar
                            name={conversation.responsible.fullName ?? "Responsável"}
                            imageUrl={conversation.responsible.profileIconUrl}
                            className="size-5"
                          />
                        ) : (
                          <UserCheck className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span className="truncate">{responsibleName ?? "Sem responsável"}</span>
                      </span>
                    </div>

                    {visibleTags.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        {visibleTags.map((tag) => (
                          <span
                            key={tag.id}
                            className="inline-flex h-5 max-w-full items-center rounded-md border px-1.5 text-[11px] font-medium"
                            style={tagChipStyle(tag.color)}
                          >
                            <span className="truncate">{tag.name}</span>
                          </span>
                        ))}
                        {hiddenTagCount > 0 ? (
                          <span className="text-[11px] text-muted-foreground">+{hiddenTagCount}</span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </ScrollArea>

      <TagsManagerSheet
        open={isTagsManagerOpen}
        onOpenChange={setIsTagsManagerOpen}
        tags={tags}
        onCreateTag={onCreateTag}
        onUpdateTag={onUpdateTag}
        onDeleteTag={onDeleteTag}
      />
    </aside>
  )
}

function getInitials(name: string | null | undefined, phone: string): string {
  const source = name?.trim() || phone
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}
