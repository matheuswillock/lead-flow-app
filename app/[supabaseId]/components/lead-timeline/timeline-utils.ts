import type { LeadActivityResponseDTO } from "@/app/api/v1/leads/DTO/leadResponseDTO"
import { resolveActivityKind, type ActivityFilter } from "@/components/lead-activity/activityKinds"

export type TimelineFilterValue = "all" | ActivityFilter

export const TIMELINE_FILTER_OPTIONS: Array<{ value: TimelineFilterValue; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "note", label: "Comentários" },
  { value: "quote", label: "Cotações" },
  { value: "call", label: "Ligações" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "E-mails" },
  { value: "status_change", label: "Status" },
  { value: "task", label: "Tarefas" },
  { value: "studio_bot", label: "Studio Bot" },
]

export function activityMatchesFilter(activity: LeadActivityResponseDTO, filter: TimelineFilterValue): boolean {
  return filter === "all" || resolveActivityKind(activity).filter === filter
}
