import type {
  DeletedLeadHistory,
  DeletedLeadHistoryActivity,
  DeletedLeadHistorySchedule,
  LeadAuditTrailItem,
} from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import { auditAreaFromMetadata, toDeletedLeadAuditEntry, type DeletedLeadAuditEntry } from "./deletedLeadView"

/** Junta a trilha com o que ela não grava (atividades e criações anteriores), do mais recente ao mais antigo. */
export function toDeletedLeadHistoryEntries(
  trail: readonly LeadAuditTrailItem[],
  history: DeletedLeadHistory | null,
  names: ReadonlyMap<string, string>,
): DeletedLeadAuditEntry[] {
  const entries = trail.map((item) => toDeletedLeadAuditEntry(item, names))
  if (history) entries.push(...missingHistoryEntries(trail, history))
  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

function missingHistoryEntries(trail: readonly LeadAuditTrailItem[], history: DeletedLeadHistory): DeletedLeadAuditEntry[] {
  const creations = trail.filter((item) => item.event === "CREATE")
  const leadCreated = creations.some((item) => auditAreaFromMetadata(item.metadata) === "lead")
  const auditedScheduleIds = new Set(
    creations.filter((item) => auditAreaFromMetadata(item.metadata) === "schedule").map((item) => auditedRowId(item.after)),
  )
  return [
    ...history.activities.map(activityEntry),
    ...history.schedules.filter((schedule) => !auditedScheduleIds.has(schedule.id)).map(scheduleEntry),
    ...(leadCreated ? [] : [creationEntry("lead-created", "lead", history.createdAt, history.creatorName)]),
  ]
}

function auditedRowId(after: unknown): unknown {
  return typeof after === "object" && after !== null ? (after as { id?: unknown }).id : undefined
}

function creationEntry(id: string, area: string, createdAt: Date, actorName: string | null): DeletedLeadAuditEntry {
  return {
    id,
    action: "CREATE",
    event: "CREATE",
    area,
    actorName,
    source: null,
    createdAt: createdAt.toISOString(),
    before: null,
    after: null,
    changedFields: [],
    references: [],
    activityType: null,
    detail: null,
  }
}

function activityEntry(activity: DeletedLeadHistoryActivity): DeletedLeadAuditEntry {
  return {
    ...creationEntry(`activity-${activity.id}`, "activity", activity.createdAt, activity.authorName),
    activityType: activity.type,
    detail: activity.body,
  }
}

function scheduleEntry(schedule: DeletedLeadHistorySchedule): DeletedLeadAuditEntry {
  const after = {
    date: schedule.date.toISOString(),
    meetingTitle: schedule.meetingTitle,
    meetingType: schedule.meetingType,
    meetingLink: schedule.meetingLink,
    notes: schedule.notes,
    extraGuests: schedule.extraGuests.join(", ") || null,
  }
  return {
    ...creationEntry(`schedule-${schedule.id}`, "schedule", schedule.createdAt, null),
    after,
    changedFields: Object.entries(after).flatMap(([key, value]) => (value === null ? [] : [key])),
  }
}
