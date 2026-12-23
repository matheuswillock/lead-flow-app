import type { DeletedLeadKind, DeletedLeadRow, LeadAuditTrailItem } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import { daysUntilPurge } from "@/lib/leads/lead-deletion-policy"

/** Linha da lixeira como a tela recebe. Sem `deletedByProfileId`, `sdrProfileId` e `closerProfileId`: os filtros usam as opções. */
export type DeletedLeadView = {
  id: string
  kind: DeletedLeadKind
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

/**
 * `canRestore` é falso para lead mesclado (a mesclagem é definitiva) e para lead de estúdio cujo time
 * foi excluído (é preciso restaurar o time antes).
 */
export function toDeletedLeadView(row: DeletedLeadRow, now: Date): DeletedLeadView {
  return {
    id: row.id,
    kind: row.kind,
    teamId: row.teamId,
    teamName: row.teamName,
    teamDeleted: row.teamDeleted,
    leadCode: row.leadCode,
    name: row.name,
    phone: row.phone,
    email: row.email,
    status: row.status,
    source: row.source,
    deletedAt: row.deletedAt.toISOString(),
    purgeAfter: row.purgeAfter ? row.purgeAfter.toISOString() : null,
    daysUntilPurge: row.purgeAfter ? daysUntilPurge(row.purgeAfter, now) : null,
    deletedByName: row.deletedByName,
    sdrName: row.sdrName,
    sdrAvatarUrl: row.sdrAvatarUrl,
    closerName: row.closerName,
    closerAvatarUrl: row.closerAvatarUrl,
    merged: row.merged,
    mergedIntoLeadId: row.mergedIntoLeadId,
    mergedIntoLeadCode: row.mergedIntoLeadCode,
    canRestore: !row.merged && !row.teamDeleted,
  }
}

export type DeletedLeadAuditValues = Record<string, string | number | boolean | null>

/** Pessoa, time ou tag citada numa movimentação: só o nome, nunca o id. */
export type DeletedLeadAuditReference = {
  field: "sdr" | "closer" | "team" | "tag"
  before: string | null
  after: string | null
}

export type DeletedLeadAuditEntry = {
  id: string
  action: string
  event: string | null
  /** Área da trilha ("lead", "schedule", "tag"...), vinda da tabela; null quando não é conhecida. */
  area: string | null
  actorName: string | null
  source: string | null
  createdAt: string
  before: DeletedLeadAuditValues | null
  after: DeletedLeadAuditValues | null
  /** Nomes seguros dos campos que mudaram ("status", "sdr", "closer", "team"...). Sem ids. */
  changedFields: string[]
  references: DeletedLeadAuditReference[]
  /** Tipo da atividade ("note", "call"...), só nas atividades. */
  activityType: string | null
  /** Texto da atividade. */
  detail: string | null
}

/** Chaves que não vão para a tela: identificadores (`id`, `teamId`...) e qualquer coisa que pareça segredo. */
const HIDDEN_AUDIT_KEY = /(^id$|Id$|_id$|token|secret|password|senha|payload|storagePath|hash)/i
/** Valor que é um id interno (UUID), venha de qual campo vier (`assignedTo`, `closerId`...). */
const UUID_VALUE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Listas de texto que a tela mostra juntas (convidados da reunião). */
const TEXT_LIST_KEYS: ReadonlySet<string> = new Set(["extraGuests"])

/** Só valores escalares sem id interno; objetos e listas (JSON aninhado) ficam de fora. */
export function sanitizeAuditValues(value: unknown): DeletedLeadAuditValues | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null
  const safe: DeletedLeadAuditValues = {}
  for (const [key, field] of Object.entries(value)) {
    if (HIDDEN_AUDIT_KEY.test(key)) continue
    if (TEXT_LIST_KEYS.has(key) && Array.isArray(field)) {
      safe[key] = field.filter((item) => typeof item === "string").join(", ")
      continue
    }
    if (typeof field === "string" && UUID_VALUE.test(field)) continue
    if (field === null || typeof field === "string" || typeof field === "number" || typeof field === "boolean") {
      safe[key] = field
    }
  }
  return safe
}

/** Tabela gravada pelo trigger de auditoria -> área da tela. Tabela fora da lista não é exposta. */
const AUDIT_AREA_BY_TABLE: Readonly<Record<string, string>> = {
  corretor_studio_leads: "lead",
  backoffice_leads: "lead",
  corretor_studio_leads_schedule: "schedule",
  backoffice_leads_schedule: "schedule",
  corretor_studio_lead_tag_assignments: "tag",
  corretor_studio_tasks: "task",
  corretor_studio_lead_activities: "activity",
  corretor_studio_lead_transfers: "transfer",
  corretor_studio_lead_attachments: "attachment",
  corretor_studio_lead_custom_field_values: "customField",
  corretor_studio_lead_document_requests: "document",
  corretor_studio_lead_document_request_items: "document",
  corretor_studio_lead_finalized: "contract",
  corretor_studio_lead_portfolio: "portfolio",
}

export function auditAreaFromMetadata(metadata: unknown): string | null {
  if (typeof metadata !== "object" || metadata === null) return null
  const table = (metadata as { table?: unknown }).table
  return typeof table === "string" ? (AUDIT_AREA_BY_TABLE[table] ?? null) : null
}

/** Campos que mudam sem ser escalares da tela: a chave com id vira um nome seguro. */
const ID_FIELD_NAMES: ReadonlyArray<[RegExp, string]> = [
  // No lead, o SDR responsável é a coluna `assignedTo`.
  [/^assignedTo$|sdr/i, "sdr"],
  [/closer/i, "closer"],
  [/team/i, "team"],
]

/** Colunas com id que viram nome no histórico. */
const REFERENCE_COLUMNS: ReadonlyArray<[string, DeletedLeadAuditReference["field"]]> = [
  ["assignedTo", "sdr"],
  ["sdrBackofficeUserId", "sdr"],
  ["closerId", "closer"],
  ["closerBackofficeUserId", "closer"],
  ["teamId", "team"],
  ["tagId", "tag"],
]

function referenceId(value: unknown): string | null {
  return typeof value === "string" && UUID_VALUE.test(value) ? value : null
}

/** Ids de pessoas, times e tags citados na trilha, sem repetição, para buscar os nomes de uma vez. */
export function auditReferenceIds(items: readonly LeadAuditTrailItem[]): string[] {
  const ids = new Set<string>()
  for (const item of items) {
    for (const source of [asRecord(item.before), asRecord(item.after)]) {
      for (const [column] of REFERENCE_COLUMNS) {
        const id = referenceId(source?.[column])
        if (id) ids.add(id)
      }
    }
  }
  return [...ids]
}

function auditReferences(item: LeadAuditTrailItem, names: ReadonlyMap<string, string>): DeletedLeadAuditReference[] {
  const before = asRecord(item.before)
  const after = asRecord(item.after)
  return REFERENCE_COLUMNS.flatMap(([column, field]) => {
    const beforeId = referenceId(before?.[column])
    const afterId = referenceId(after?.[column])
    if (beforeId === afterId) return []
    const beforeName = beforeId ? (names.get(beforeId) ?? null) : null
    const afterName = afterId ? (names.get(afterId) ?? null) : null
    return beforeName || afterName ? [{ field, before: beforeName, after: afterName }] : []
  })
}

/** Carimbos de tempo não contam como mudança. */
const NOT_A_CHANGE = /^(createdAt|updatedAt)$/

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

/** Nomes seguros dos campos que mudaram: escalares que a tela mostra e trocas de SDR, closer ou time. */
function changedFieldNames(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  shown: DeletedLeadAuditValues,
): string[] {
  const names: string[] = []
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])
  for (const key of keys) {
    if (NOT_A_CHANGE.test(key) || sameValue(before?.[key], after?.[key])) continue
    const idField = ID_FIELD_NAMES.find(([pattern]) => pattern.test(key))
    const name = idField ? idField[1] : key in shown ? key : null
    if (name && !names.includes(name)) names.push(name)
  }
  return names
}

const NO_NAMES: ReadonlyMap<string, string> = new Map()

export function toDeletedLeadAuditEntry(
  item: LeadAuditTrailItem,
  names: ReadonlyMap<string, string> = NO_NAMES,
): DeletedLeadAuditEntry {
  const before = sanitizeAuditValues(item.before)
  const after = sanitizeAuditValues(item.after)
  const shown: DeletedLeadAuditValues = { ...(before ?? {}), ...(after ?? {}) }
  return {
    id: item.id,
    action: item.action,
    event: item.event,
    area: auditAreaFromMetadata(item.metadata),
    actorName: item.actorName,
    source: item.source,
    createdAt: item.createdAt.toISOString(),
    before,
    after,
    changedFields: changedFieldNames(asRecord(item.before), asRecord(item.after), shown),
    references: auditReferences(item, names),
    activityType: null,
    detail: null,
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}
