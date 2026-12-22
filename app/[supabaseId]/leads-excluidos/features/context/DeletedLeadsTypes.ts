import type {
  DeletedLeadAuditEntry,
  DeletedLeadItem,
  DeletedLeadPeopleOptions,
} from "@/components/deleted-leads/deletedLeadTypes"

/** Resposta de `GET /api/v1/leads/deleted` (result do Output). */
export type DeletedLeadsPage = {
  items: DeletedLeadItem[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  sort: string
  dir: string
  options: DeletedLeadPeopleOptions
  /** ISO do fim da pausa de exclusões do time, enquanto ela vale. */
  deletionPausedUntil: string | null
}

export type RestoreLeadOutcome = {
  googleMeetingNeedsRescheduling: boolean
}

export type DeletedLeadsAudit = {
  items: DeletedLeadAuditEntry[]
}
