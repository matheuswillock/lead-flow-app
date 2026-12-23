"use client"

import { type CSSProperties, useState } from "react"
import { Check, Loader2, Tag } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/reui/popover"
import { cn } from "@/lib/utils"
import type { WhatsAppTeamTag } from "../context/WhatsAppStudioTypes"

interface WhatsAppLeadTagsControlProps {
  leadTags: WhatsAppTeamTag[]
  onLoadTeamTags: () => Promise<WhatsAppTeamTag[]>
  onAddTag: (tag: WhatsAppTeamTag) => Promise<boolean>
  onRemoveTag: (tagId: string) => Promise<boolean>
}

// Paleta fixa de etiquetas: o texto deriva da cor (--stage-foreground-mix) para passar 4.5:1 nos dois temas.
export function tagChipStyle(color: string): CSSProperties {
  return {
    backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
    borderColor: `color-mix(in srgb, ${color} 45%, transparent)`,
    color: `color-mix(in oklab, ${color} var(--stage-foreground-mix), var(--foreground))`,
  }
}

/** Chip de etiqueta do lead: Badge da ReUI com ícone de etiqueta e cor da etiqueta. */
export function LeadTagBadge({
  tag,
  size = "default",
}: {
  tag: { id: string; name: string; color: string }
  size?: "xs" | "sm" | "default"
}) {
  return (
    <Badge
      variant="outline"
      size={size}
      radius="full"
      className="max-w-full gap-1"
      style={tagChipStyle(tag.color)}
    >
      <Tag aria-hidden="true" className="size-3 shrink-0" />
      <span className="truncate">{tag.name}</span>
    </Badge>
  )
}

export function WhatsAppLeadTagsControl({
  leadTags,
  onLoadTeamTags,
  onAddTag,
  onRemoveTag,
}: WhatsAppLeadTagsControlProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [teamTags, setTeamTags] = useState<WhatsAppTeamTag[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [pendingTagId, setPendingTagId] = useState<string | null>(null)

  const appliedIds = new Set(leadTags.map((tag) => tag.id))

  const handleOpenChange = async (open: boolean) => {
    setIsOpen(open)
    if (!open) return
    setIsLoading(true)
    setTeamTags(await onLoadTeamTags())
    setIsLoading(false)
  }

  const toggleTag = async (tag: WhatsAppTeamTag) => {
    setPendingTagId(tag.id)
    if (appliedIds.has(tag.id)) {
      await onRemoveTag(tag.id)
    } else {
      await onAddTag(tag)
    }
    setPendingTagId(null)
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {leadTags.map((tag) => (
        <LeadTagBadge key={tag.id} tag={tag} />
      ))}

      <Popover open={isOpen} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="min-h-11 gap-1.5 md:min-h-8">
            <Tag aria-hidden="true" className="size-3.5" />
            Etiquetas
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-2">
          {isLoading ? (
            <div className="flex items-center gap-2 p-2 text-xs text-muted-foreground">
              <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
              Carregando etiquetas…
            </div>
          ) : teamTags.length === 0 ? (
            <p className="p-2 text-xs text-muted-foreground">Nenhuma etiqueta cadastrada no time.</p>
          ) : (
            <ul className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
              {teamTags.map((tag) => {
                const applied = appliedIds.has(tag.id)
                return (
                  <li key={tag.id}>
                    <button
                      type="button"
                      aria-pressed={applied}
                      disabled={pendingTagId !== null}
                      onClick={() => void toggleTag(tag)}
                      className={cn(
                        "flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-start text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 md:min-h-8",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="size-3 shrink-0 rounded-full"
                        style={{ backgroundColor: tag.color }}
                      />
                      <span className="flex-1 truncate">{tag.name}</span>
                      {applied ? <Check aria-hidden="true" className="size-4 text-primary" /> : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </PopoverContent>
      </Popover>
    </div>
  )
}
