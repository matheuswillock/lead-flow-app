import type { LeadAuditSource } from "@/lib/leads/lead-audit-context"

/** Tabela física de cada tipo de lead na lixeira. teamId nulo = backoffice. */
export type LeadDeletionTable = "corretor_studio_leads" | "backoffice_leads"

export type LeadDeletionSeriesSummary = {
  burstId: string
  seriesNumber: number
  pausedUntil: Date
  sendAlertEmail: boolean
}

export type SoftDeleteInput = {
  leadId: string
  teamId: string
  actorProfileId: string
  source: "app" | "mcp"
  reason?: string | null
  now?: Date
}

export type SoftDeleteResult =
  | { status: "deleted"; purgeAfter: Date; series: LeadDeletionSeriesSummary | null }
  | { status: "paused"; pausedUntil: Date; retryAfterSeconds: number }
  | { status: "not_found" }

export type RestoreInput = {
  leadId: string
  teamId: string | null
  actorProfileId: string
  source: "app" | "backoffice"
}

export type RestoreResult =
  | { status: "restored" }
  | { status: "not_found" }
  | { status: "merged" }
  | { status: "conflict"; field: "email" | "cnpj"; conflictingLeadId: string | null }

export type PurgeNowInput = {
  leadId: string
  teamId: string
  actorProfileId: string
  confirmLeadCode: string
  now?: Date
}

/**
 * `storagePaths` são caminhos no bucket `STORAGE_BUCKETS.LEAD_ATTACHMENTS`
 * (anexos e contratos de lead compartilham o bucket). Quem chama remove os objetos.
 */
export type PurgeNowResult =
  | { status: "purged"; storagePaths: string[]; series: LeadDeletionSeriesSummary | null }
  | { status: "paused"; pausedUntil: Date; retryAfterSeconds: number }
  | { status: "not_found" }
  | { status: "code_mismatch" }

export type PurgeExpiredInput = { now: Date; limit: number }

export type PurgeExpiredResult = {
  purged: { id: string; table: LeadDeletionTable; storagePaths: string[] }[]
  /** `error` é só um código técnico (SQLSTATE ou rótulo), nunca dado pessoal. */
  failed: { id: string; table: LeadDeletionTable; error: string }[]
}

export type DeletedLeadSort = "deletedAt" | "purgeAfter"

export type DeletedLeadListQuery = {
  /** Nulo = visão do backoffice, sem recorte por time. */
  teamId: string | null
  /** Só leads de times cujo master é este perfil. */
  masterProfileId?: string | null
  page: number
  pageSize: 10 | 25 | 50 | 100
  sort: DeletedLeadSort
  dir: "asc" | "desc"
  q?: string | null
  from?: Date | null
  to?: Date | null
  deletedBy?: string | null
  /** Perfil SDR (responsável atual do lead). */
  sdr?: string | null
  closer?: string | null
  status?: string | null
  /** Origem da exclusão, lida da linha de auditoria (app, mcp, backoffice...). */
  source?: LeadAuditSource | null
  /** Só leads cuja purga cai em até N dias. */
  expiresInDays?: number | null
  now?: Date
}

export type DeletedLeadRow = {
  id: string
  teamId: string | null
  leadCode: string
  name: string
  phone: string | null
  email: string | null
  status: string | null
  deletedAt: Date
  purgeAfter: Date | null
  deletedByProfileId: string | null
  deletedByName: string | null
  sdrName: string | null
  closerName: string | null
  source: string | null
}

export type DeletedLeadListResult = { items: DeletedLeadRow[]; total: number }

export type LeadAuditTrailItem = {
  id: string
  action: string
  event: string | null
  actorProfileId: string | null
  actorName: string | null
  source: string | null
  createdAt: Date
  before: unknown
  after: unknown
  metadata: unknown
}

export interface ILeadDeletionRepository {
  softDelete(input: SoftDeleteInput): Promise<SoftDeleteResult>
  purgeNow(input: PurgeNowInput): Promise<PurgeNowResult>
  restore(input: RestoreInput): Promise<RestoreResult>
  purgeExpired(input: PurgeExpiredInput): Promise<PurgeExpiredResult>
  list(input: DeletedLeadListQuery): Promise<DeletedLeadListResult>
  getAuditTrail(input: { leadId: string; teamId: string | null }): Promise<LeadAuditTrailItem[]>
}
