import type { DeletedLeadCard } from "@/lib/leads/deleted-lead-card"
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
 * `storagePaths`: arquivos do lead (anexos, contrato e mídia das conversas só dele). O bucket de cada
 * um está na fila de arquivos, gravada na mesma transação.
 */
export type PurgeNowResult =
  | { status: "purged"; storagePaths: string[]; series: LeadDeletionSeriesSummary | null }
  | { status: "paused"; pausedUntil: Date; retryAfterSeconds: number }
  | { status: "not_found" }
  | { status: "code_mismatch" }

/** `excludeIds`: leads já tentados nesta execução (falhas), para a fila não travar no mesmo lead. */
export type PurgeExpiredInput = { now: Date; limit: number; excludeIds?: string[] }

export type PurgeExpiredResult = {
  purged: { id: string; table: LeadDeletionTable; storagePaths: string[] }[]
  /** `error` é só um código técnico (SQLSTATE ou rótulo), nunca dado pessoal. */
  failed: { id: string; table: LeadDeletionTable; error: string }[]
}

export type DeletedLeadSort = "deletedAt" | "purgeAfter"

export type DeletedLeadPageSize = 10 | 25 | 50 | 100

/** Tabela de origem de um lead na lixeira: estúdio (corretor_studio_leads) ou backoffice (backoffice_leads). */
export type DeletedLeadKind = "studio" | "backoffice"

/** App: um time. Backoffice: todos os times e/ou os leads do próprio backoffice. */
export type DeletedLeadListScope =
  | { kind: "team"; teamId: string }
  /**
   * `masterId` (perfil master do cliente): só os times desse cliente, inclusive os excluídos.
   * Só se aplica a leads de estúdio; com ele, `leadKinds` deve ser `["studio"]`.
   */
  | { kind: "backoffice"; leadKinds: DeletedLeadKind[]; masterId?: string | null }

export type DeletedLeadListQuery = {
  scope: DeletedLeadListScope
  page: number
  pageSize: DeletedLeadPageSize
  sort: DeletedLeadSort
  dir: "asc" | "desc"
  q?: string | null
  /** Início do primeiro dia do filtro (inclusive). */
  from?: Date | null
  /** Início do dia seguinte ao último dia do filtro: o último dia entra inteiro. */
  toExclusive?: Date | null
  deletedBy?: string | null
  /** Perfil SDR (responsável atual do lead). */
  sdr?: string | null
  closer?: string | null
  status?: string | null
  /** Origem da exclusão, lida da linha de auditoria (app, mcp, backoffice...). */
  source?: LeadAuditSource | null
  /** Só leads cuja purga cai antes deste instante. */
  purgeBefore?: Date | null
  now?: Date
}

/**
 * Uma linha da lixeira, no mesmo formato para estúdio e backoffice. `teamId`, `teamName` e
 * `teamDeleted` são nulos/falsos no backoffice; `leadCode` é nulo no backoffice (não tem código).
 * `merged` vem do último evento de exclusão (MERGE); `mergedIntoLeadCode` só existe no mesmo time.
 */
export type DeletedLeadRow = {
  kind: DeletedLeadKind
  id: string
  teamId: string | null
  teamName: string | null
  teamDeleted: boolean
  leadCode: string | null
  name: string
  phone: string | null
  email: string | null
  status: string | null
  deletedAt: Date
  purgeAfter: Date | null
  deletedByProfileId: string | null
  deletedByName: string | null
  sdrProfileId: string | null
  sdrName: string | null
  sdrAvatarUrl: string | null
  closerProfileId: string | null
  closerName: string | null
  closerAvatarUrl: string | null
  source: string | null
  merged: boolean
  mergedIntoLeadId: string | null
  mergedIntoLeadCode: string | null
}

export type DeletedLeadFilterOption = { id: string; name: string; avatarUrl: string | null }

/** Opções dos filtros, calculadas sobre o escopo inteiro (sem os filtros da busca). */
export type DeletedLeadFilterOptions = {
  deletedBy: DeletedLeadFilterOption[]
  sdr: DeletedLeadFilterOption[]
  closer: DeletedLeadFilterOption[]
}

export type DeletedLeadListResult = {
  items: DeletedLeadRow[]
  total: number
  options: DeletedLeadFilterOptions
}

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

export type DeletedLeadHistorySchedule = {
  id: string
  date: Date
  meetingTitle: string | null
  meetingLink: string | null
  meetingType: string | null
  notes: string | null
  extraGuests: string[]
  createdAt: Date
}

export type DeletedLeadHistoryActivity = {
  id: string
  type: string
  body: string | null
  createdAt: Date
  authorName: string | null
}

/** Dados do próprio lead que completam a trilha de auditoria no histórico. */
export type DeletedLeadHistory = {
  createdAt: Date
  creatorName: string | null
  schedules: DeletedLeadHistorySchedule[]
  activities: DeletedLeadHistoryActivity[]
}

export interface ILeadDeletionRepository {
  softDelete(input: SoftDeleteInput): Promise<SoftDeleteResult>
  purgeNow(input: PurgeNowInput): Promise<PurgeNowResult>
  restore(input: RestoreInput): Promise<RestoreResult>
  purgeExpired(input: PurgeExpiredInput): Promise<PurgeExpiredResult>
  list(input: DeletedLeadListQuery): Promise<DeletedLeadListResult>
  /** Fim da pausa de exclusões do time, só se ainda estiver valendo em `now`; senão null. */
  getDeletionPausedUntil(input: { teamId: string; now: Date }): Promise<Date | null>
  getAuditTrail(input: { leadId: string; teamId: string | null }): Promise<LeadAuditTrailItem[]>
  /** Só para lead na lixeira do time pedido (ou de qualquer um, sem time). Senão null. */
  getHistory(input: { leadId: string; teamId: string | null }): Promise<DeletedLeadHistory | null>
  /** Nomes de pessoas, times e tags pelos ids citados na trilha. */
  findReferenceNames(ids: string[]): Promise<Map<string, string>>
  /** Card completo, só leitura. Null quando o lead não está na lixeira do time pedido. */
  getCard(input: { leadId: string; teamId: string | null }): Promise<DeletedLeadCard | null>
}
