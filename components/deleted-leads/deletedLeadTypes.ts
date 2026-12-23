/** Tipos da lixeira de leads que os componentes recebem por props. Espelham a API (sem dependência do app). */

export type DeletedLeadKindValue = "studio" | "backoffice"

export type DeletedLeadItem = {
  id: string
  kind: DeletedLeadKindValue
  teamId: string | null
  teamName: string | null
  teamDeleted: boolean
  leadCode: string | null
  name: string
  phone: string | null
  email: string | null
  status: string | null
  source: string | null
  deletedAt: string
  purgeAfter: string | null
  daysUntilPurge: number | null
  deletedByName: string | null
  sdrName: string | null
  sdrAvatarUrl: string | null
  closerName: string | null
  closerAvatarUrl: string | null
  merged: boolean
  mergedIntoLeadId: string | null
  mergedIntoLeadCode: string | null
  canRestore: boolean
}

export type DeletedLeadAuditValues = Record<string, string | number | boolean | null>

/** Pessoa, time ou tag citada na movimentação, pelo nome. */
export type DeletedLeadAuditReference = {
  field: "sdr" | "closer" | "team" | "tag"
  before: string | null
  after: string | null
}

export type DeletedLeadAuditEntry = {
  id: string
  action: string
  event: string | null
  area: string | null
  actorName: string | null
  source: string | null
  createdAt: string
  before: DeletedLeadAuditValues | null
  after: DeletedLeadAuditValues | null
  changedFields: string[]
  references: DeletedLeadAuditReference[]
  /** Tipo da atividade do CRM ("note", "call", "schedule"...). Só nas atividades. */
  activityType: string | null
  /** Texto da atividade. */
  detail: string | null
}

export type DeletedLeadFilterOption = { id: string; name: string; avatarUrl: string | null }

export type DeletedLeadSortField = "deletedAt" | "purgeAfter"
export type DeletedLeadSortDirection = "asc" | "desc"

/** Resposta de `GET /api/v1/leads/deleted` e `GET /api/v1/backoffice/deleted-leads` (result do Output). */
export type DeletedLeadsPage = {
  items: DeletedLeadItem[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  sort: string
  dir: string
  options: DeletedLeadPeopleOptions
  /** ISO do fim da pausa de exclusões do time, enquanto ela vale. Sempre null no backoffice. */
  deletionPausedUntil: string | null
}

export type RestoreLeadOutcome = {
  googleMeetingNeedsRescheduling: boolean
}

/** Rótulos de quem excluiu, SDR e closer, para os filtros. */
export type DeletedLeadPeopleOptions = {
  deletedBy: DeletedLeadFilterOption[]
  sdr: DeletedLeadFilterOption[]
  closer: DeletedLeadFilterOption[]
}
