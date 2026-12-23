"use client"

import * as React from "react"
import { Tag } from "lucide-react"
import { HEADER_FILTER_LABELS, HEADER_FILTER_OPERATOR_LABELS, MULTI_ANY_OF_OPERATOR } from "@/app/[supabaseId]/components/header-filters/filterPtBrLocale"
import { Filters } from "@/components/reui/filters/filters"
import { FilterMenu } from "@/components/reui/filters/filters-editors"
import { flattenFilterConditions } from "@/components/reui/filters/filters-query"
import type {
  FilterEditorProps,
  FilterField,
  FilterOption,
  FilterQuery,
} from "@/components/reui/filters/filters-types"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/reui/button"
import { cn } from "@/lib/utils"
import {
  UNASSIGNED_FILTER_VALUE,
  type ConversationListFilters,
  type LeadTagOption,
  type TeamMemberOption,
} from "../context/WhatsAppStudioFilterTypes"
import { LEAD_STATUS_VALUES, getLeadStatusBadgeMeta } from "./leadStatusBadge"

const TAGS_EDITOR_NAME = "conversation-tags"

const UNASSIGNED_OPTION: FilterOption = {
  value: UNASSIGNED_FILTER_VALUE,
  label: "Sem atribuição",
  exclusive: true,
}

const FILTER_TARGET: Record<string, keyof ConversationListFilters> = {
  tags: "tagIds",
  status: "leadStatuses",
  responsible: "responsibleIds",
  sdr: "sdrIds",
  closer: "closerIds",
}

export function getPersonInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase()
  return name.trim().slice(0, 2).toUpperCase()
}

export function PersonAvatar({
  name,
  imageUrl,
  className,
}: {
  name: string
  imageUrl: string | null
  className?: string
}) {
  return (
    <Avatar className={cn("size-5", className)}>
      <AvatarImage src={imageUrl ?? undefined} alt="" />
      <AvatarFallback className="text-xs font-semibold">{getPersonInitials(name)}</AvatarFallback>
    </Avatar>
  )
}

interface TagsFieldData {
  onManageTags: () => void
}

/** Editor do filtro de etiquetas: lista multi-seleção e a linha fixa "+ Nova etiqueta". */
function TagsFilterEditor({
  field,
  value,
  commit,
  cancel,
  autoFocusProps,
  labels,
  onValueChange,
}: FilterEditorProps<unknown, unknown>) {
  const selected = Array.isArray(value) ? (value as string[]) : []
  const items = (field.options ?? []).map((option) => ({
    value: option.value,
    label: option.label,
    icon: option.icon,
  }))
  const data = field.data as TagsFieldData | undefined

  const handleSelectionChange = (next: string[]) => {
    onValueChange(next)
    commit(next, { close: false })
  }

  return (
    <div className="flex w-full flex-col">
      <FilterMenu
        items={items}
        selected={selected}
        multiple
        onSelectionChange={handleSelectionChange}
        labels={labels}
        ariaLabel="Etiquetas"
        searchPlaceholder={field.placeholder ?? "Buscar etiqueta"}
        autoFocusProps={autoFocusProps}
        maxHeight={240}
      />
      <div className="border-t p-1">
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 w-full justify-start"
          onClick={() => {
            cancel()
            data?.onManageTags()
          }}
        >
          + Nova etiqueta
        </Button>
      </div>
    </div>
  )
}

function memberOption(member: TeamMemberOption): FilterOption {
  const label = member.fullName || member.email
  return {
    value: member.profileId,
    label,
    icon: <PersonAvatar name={label} imageUrl={member.profileIconUrl} />,
  }
}

export function buildConversationFilterFields(input: {
  tags: LeadTagOption[]
  members: TeamMemberOption[]
  onManageTags: () => void
}): FilterField[] {
  const { tags, members, onManageTags } = input
  const withFunction = (fn: string) =>
    members.filter((member) => member.functions.includes(fn)).map(memberOption)

  return [
    {
      id: "tags",
      label: "Etiquetas",
      icon: <Tag />,
      type: "multiselect",
      operators: MULTI_ANY_OF_OPERATOR,
      editor: TAGS_EDITOR_NAME,
      data: { onManageTags } satisfies TagsFieldData,
      options: tags.map((tag) => ({
        value: tag.id,
        label: tag.name,
        icon: <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: tag.color }} />,
      })),
    },
    {
      id: "status",
      label: "Status da pipeline",
      type: "multiselect",
      operators: MULTI_ANY_OF_OPERATOR,
      options: LEAD_STATUS_VALUES.map((value) => ({
        value,
        label: getLeadStatusBadgeMeta(value).label,
      })),
    },
    {
      id: "responsible",
      label: "Responsável",
      type: "multiselect",
      operators: MULTI_ANY_OF_OPERATOR,
      options: [...members.map(memberOption), UNASSIGNED_OPTION],
    },
    {
      id: "sdr",
      label: "SDR",
      type: "multiselect",
      operators: MULTI_ANY_OF_OPERATOR,
      options: [...withFunction("SDR"), UNASSIGNED_OPTION],
    },
    {
      id: "closer",
      label: "Closer",
      type: "multiselect",
      operators: MULTI_ANY_OF_OPERATOR,
      options: [...withFunction("CLOSER"), UNASSIGNED_OPTION],
    },
  ]
}

/** Converte a árvore do filtro em params da listagem. Regras incompletas ficam de fora. */
export function toConversationListFilters(query: FilterQuery): ConversationListFilters {
  const next: ConversationListFilters = {
    tagIds: [],
    leadStatuses: [],
    responsibleIds: [],
    sdrIds: [],
    closerIds: [],
  }
  for (const condition of flattenFilterConditions(query)) {
    const target = FILTER_TARGET[String(condition.field)]
    if (!target) continue
    for (const raw of condition.values) {
      const value = String(raw)
      if (value && !next[target].includes(value)) next[target].push(value)
    }
  }
  return next
}

export const CONVERSATION_FILTER_EDITORS = { [TAGS_EDITOR_NAME]: TagsFilterEditor }

interface ConversationFiltersProps {
  query: FilterQuery
  onQueryChange: (next: FilterQuery) => void
  tags: LeadTagOption[]
  members: TeamMemberOption[]
  onManageTags: () => void
}

export function ConversationFilters({
  query,
  onQueryChange,
  tags,
  members,
  onManageTags,
}: ConversationFiltersProps) {
  const fields = React.useMemo(
    () => buildConversationFilterFields({ tags, members, onManageTags }),
    [tags, members, onManageTags],
  )

  return (
    <Filters
      fields={fields}
      query={query}
      onQueryChange={onQueryChange}
      variant="basic"
      size="sm"
      showClear
      labels={HEADER_FILTER_LABELS}
      operatorLabels={HEADER_FILTER_OPERATOR_LABELS}
      editors={CONVERSATION_FILTER_EDITORS}
      className="flex-wrap max-md:[&_[data-slot=filter-chip]]:min-h-11"
    />
  )
}
