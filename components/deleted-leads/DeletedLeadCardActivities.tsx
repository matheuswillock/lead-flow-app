"use client"

import { useMemo, useRef } from "react"
import { LeadActivityTimeline } from "@/app/[supabaseId]/components/lead-timeline/LeadActivityTimeline"
import type { LeadActivityResponseDTO } from "@/app/api/v1/leads/DTO/leadResponseDTO"
import type { DeletedLeadCard, DeletedLeadCardActivity } from "@/lib/leads/deleted-lead-card"
import { CardEmpty } from "./DeletedLeadCardFields"

const SAO_PAULO_TZ = "America/Sao_Paulo"
const noReactions = () => []
const noop = () => undefined

function toTimelineActivity(activity: DeletedLeadCardActivity): LeadActivityResponseDTO {
  return {
    id: activity.id,
    type: activity.type,
    body: activity.body,
    payload: activity.payload,
    createdAt: activity.createdAt,
    author: activity.author
      ? { id: "", fullName: activity.author.name, email: "", avatarUrl: activity.author.avatarUrl }
      : null,
  }
}

/** A mesma linha do tempo do CRM, sem comentar, reagir nem abrir conversa. */
export function DeletedLeadCardActivities({ card }: { card: DeletedLeadCard }) {
  const itemRefs = useRef(new Map<string, HTMLDivElement>())
  const activities = useMemo(() => card.activities.map(toTimelineActivity), [card.activities])
  if (activities.length === 0) return <CardEmpty>Nenhuma atividade registrada.</CardEmpty>
  return (
    <div className="max-lg:[&_[role=radio]]:min-h-11">
      <LeadActivityTimeline
        activities={activities}
        supabaseId=""
        scheduleTimezone={SAO_PAULO_TZ}
        highlightedActivityId={null}
        activityItemRefs={itemRefs}
        canReactToActivity={false}
        reactionPickerOpenId={null}
        onReactionPickerOpenChange={noop}
        onToggleReaction={noop}
        getReactionsForActivity={noReactions}
        mentionRegex={null}
      />
    </div>
  )
}
