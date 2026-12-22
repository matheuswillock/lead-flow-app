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
  closerName: string | null
  merged: boolean
  mergedIntoLeadId: string | null
  mergedIntoLeadCode: string | null
  canRestore: boolean
}

export type DeletedLeadAuditValues = Record<string, string | number | boolean | null>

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
}

export type DeletedLeadFilterOption = { id: string; name: string }

export type DeletedLeadSortField = "deletedAt" | "purgeAfter"
export type DeletedLeadSortDirection = "asc" | "desc"

/** Rótulos de quem excluiu, SDR e closer, para os filtros. */
export type DeletedLeadPeopleOptions = {
  deletedBy: DeletedLeadFilterOption[]
  sdr: DeletedLeadFilterOption[]
  closer: DeletedLeadFilterOption[]
}
