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
  closerName: string | null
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
    closerName: row.closerName,
    merged: row.merged,
    mergedIntoLeadId: row.mergedIntoLeadId,
    mergedIntoLeadCode: row.mergedIntoLeadCode,
    canRestore: !row.merged && !row.teamDeleted,
  }
}

export type DeletedLeadAuditValues = Record<string, string | number | boolean | null>

export type DeletedLeadAuditEntry = {
  id: string
  action: string
  event: string | null
  actorName: string | null
  source: string | null
  createdAt: string
  before: DeletedLeadAuditValues | null
  after: DeletedLeadAuditValues | null
}

/** Chaves que não vão para a tela: identificadores (`id`, `teamId`...) e qualquer coisa que pareça segredo. */
const HIDDEN_AUDIT_KEY = /(^id$|Id$|_id$|token|secret|password|senha|payload)/i
/** Valor que é um id interno (UUID), venha de qual campo vier (`assignedTo`, `closerId`...). */
const UUID_VALUE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Só valores escalares sem id interno; objetos e listas (JSON aninhado) ficam de fora. */
export function sanitizeAuditValues(value: unknown): DeletedLeadAuditValues | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null
  const safe: DeletedLeadAuditValues = {}
  for (const [key, field] of Object.entries(value)) {
    if (HIDDEN_AUDIT_KEY.test(key)) continue
    if (typeof field === "string" && UUID_VALUE.test(field)) continue
    if (field === null || typeof field === "string" || typeof field === "number" || typeof field === "boolean") {
      safe[key] = field
    }
  }
  return safe
}

export function toDeletedLeadAuditEntry(item: LeadAuditTrailItem): DeletedLeadAuditEntry {
  return {
    id: item.id,
    action: item.action,
    event: item.event,
    actorName: item.actorName,
    source: item.source,
    createdAt: item.createdAt.toISOString(),
    before: sanitizeAuditValues(item.before),
    after: sanitizeAuditValues(item.after),
  }
}
