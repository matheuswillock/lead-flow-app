"use client"

import { useMemo, useState, type MutableRefObject } from "react"
import type { LeadActivityReactionSummary, LeadActivityResponseDTO } from "@/app/api/v1/leads/DTO/leadResponseDTO"
import { ActivityCard } from "@/components/lead-activity/ActivityCard"
import { ActivityFeedEmpty } from "@/components/lead-activity/ActivityFeedEmpty"
import { ToggleGroup, ToggleGroupItem } from "@/components/reui/toggle-group"
import { TimelineActivityReactions } from "./TimelineActivityReactions"
import { activityMatchesFilter, TIMELINE_FILTER_OPTIONS, type TimelineFilterValue } from "./timeline-utils"
import { useDragScroll } from "./useDragScroll"

type LeadActivityTimelineProps = {
  activities: LeadActivityResponseDTO[]
  supabaseId: string
  scheduleTimezone: string
  highlightedActivityId: string | null
  activityItemRefs: MutableRefObject<Map<string, HTMLDivElement>>
  canReactToActivity: boolean
  reactionPickerOpenId: string | null
  onReactionPickerOpenChange: (activityId: string | null) => void
  onToggleReaction: (activityId: string, emoji: string, unified: string) => void
  getReactionsForActivity: (activityId: string) => LeadActivityReactionSummary[]
  mentionRegex: RegExp | null
}

export function LeadActivityTimeline({
  activities,
  supabaseId,
  scheduleTimezone,
  highlightedActivityId,
  activityItemRefs,
  canReactToActivity,
  reactionPickerOpenId,
  onReactionPickerOpenChange,
  onToggleReaction,
  getReactionsForActivity,
  mentionRegex,
}: LeadActivityTimelineProps) {
  const [typeFilter, setTypeFilter] = useState<TimelineFilterValue>("all")
  const chipsDragScroll = useDragScroll<HTMLDivElement>()

  const filteredActivities = useMemo(
    () => activities.filter((activity) => activityMatchesFilter(activity, typeFilter)),
    [activities, typeFilter]
  )

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <ToggleGroup
        type="single"
        value={typeFilter}
        onValueChange={(value) => {
          if (value) setTypeFilter(value as TimelineFilterValue)
        }}
        variant="outline"
        size="sm"
        aria-label="Filtrar atividades por tipo"
        {...chipsDragScroll}
        className="activity-scrollbar flex w-full shrink-0 flex-nowrap cursor-grab select-none justify-start gap-1 overflow-x-auto pb-1 active:cursor-grabbing"
      >
        {TIMELINE_FILTER_OPTIONS.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            className="shrink-0 whitespace-nowrap text-xs data-[state=on]:border-primary/40 data-[state=on]:bg-primary/15 data-[state=on]:text-foreground"
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="activity-scrollbar min-h-0 flex-1 overflow-y-auto pr-2">
        {filteredActivities.length === 0 ? (
          <ActivityFeedEmpty
            onClearFilter={typeFilter === "all" ? undefined : () => setTypeFilter("all")}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {filteredActivities.map((activity) => (
              <ActivityCard
                key={activity.id}
                activity={activity}
                timezone={scheduleTimezone}
                supabaseId={supabaseId}
                mentionRegex={mentionRegex}
                isHighlighted={highlightedActivityId === activity.id}
                ref={(node) => {
                  if (node) activityItemRefs.current.set(activity.id, node)
                  else activityItemRefs.current.delete(activity.id)
                }}
                footer={
                  <TimelineActivityReactions
                    activityId={activity.id}
                    reactions={getReactionsForActivity(activity.id)}
                    canReact={canReactToActivity}
                    pickerOpen={reactionPickerOpenId === activity.id}
                    onPickerOpenChange={(open) => onReactionPickerOpenChange(open ? activity.id : null)}
                    onToggleReaction={onToggleReaction}
                  />
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
