import { prisma } from "@/app/api/infra/data/prisma"
import { setLeadAuditContext } from "@/lib/leads/lead-audit-context"
import { evaluateLeadDeletion } from "@/lib/leads/lead-deletion-policy"
import type {
  LeadDeletionTable,
  PurgeExpiredInput,
  PurgeExpiredResult,
  PurgeNowInput,
  PurgeNowResult,
} from "./ILeadDeletionRepository"
import {
  LEAD_DELETION_TX_OPTIONS,
  lockDeletionGuard,
  toStoredDeletion,
} from "./leadDeletionGuardStore"
import {
  lockLead,
  profileDisplayName,
  snapshotRowOf,
} from "./leadDeletionLeadQueries"
import { recordDeletion } from "./leadDeletionSeries"
import {
  callPurgeFunction,
  enqueueLeadFilePurges,
  markPurgedInRetainedSnapshots,
  readStoragePaths,
  sweepExpiredRetention,
} from "./leadDeletionPurgeQueries"
import { safeErrorCode } from "./leadDeletionErrors"

const LEAD_TABLE: LeadDeletionTable = "corretor_studio_leads"
const EXPIRED_BATCH_ORDER = ["corretor_studio_leads", "backoffice_leads"] as const

/**
 * Purga manual de lead da lixeira: exige o código do lead. Conta para a trava do time.
 * Código errado ou lead fora da lixeira não contam; pausa não altera nada.
 */
export async function purgeLeadNow(input: PurgeNowInput): Promise<PurgeNowResult> {
  const now = input.now ?? new Date()

  return prisma.$transaction(async (tx): Promise<PurgeNowResult> => {
    const window = await lockDeletionGuard(tx, input.teamId, now)
    const lead = await lockLead(tx, input.leadId, input.teamId, true)
    if (!lead) return { status: "not_found" }
    if (lead.leadCode !== input.confirmLeadCode) return { status: "code_mismatch" }

    const decision = evaluateLeadDeletion(window.state, now)
    if (decision.status === "paused") {
      return { status: "paused", pausedUntil: decision.pausedUntil, retryAfterSeconds: decision.retryAfterSeconds }
    }

    const deletedByName = await profileDisplayName(tx, input.actorProfileId)
    // Caminhos lidos antes da purga: depois dela as linhas de anexo e contrato somem.
    const storagePaths = await readStoragePaths(tx, lead.id)

    await setLeadAuditContext(tx, { actorProfileId: input.actorProfileId, source: "app" })
    const purged = await callPurgeFunction(tx, LEAD_TABLE, lead.id, input.actorProfileId, "manual")
    if (!purged) return { status: "not_found" }

    await enqueueLeadFilePurges(tx, { leadId: lead.id, paths: storagePaths, now })
    await markPurgedInRetainedSnapshots(tx, input.teamId, lead.id)

    const item = toStoredDeletion({
      at: now,
      leadId: lead.id,
      actorProfileId: input.actorProfileId,
      kind: "purge",
      snapshot: snapshotRowOf(lead, { kind: "purge", deletedAt: now, deletedByName }),
    })
    const series = await recordDeletion(tx, {
      teamId: input.teamId,
      actorProfileId: input.actorProfileId,
      now,
      window,
      decision,
      item,
    })

    return { status: "purged", storagePaths, series }
  }, LEAD_DELETION_TX_OPTIONS)
}

type ExpiredCandidate = { id: string; table: LeadDeletionTable }

/**
 * Purga em lotes os leads da lixeira com prazo vencido, nas duas tabelas. Cada lead tem a própria
 * transação: a falha de um não para os demais. Não conta para a trava (é expiração, não ação do usuário).
 */
export async function purgeExpiredLeads(input: PurgeExpiredInput): Promise<PurgeExpiredResult> {
  await prisma.$transaction((tx) => sweepExpiredRetention(tx, input.now), LEAD_DELETION_TX_OPTIONS)

  const candidates = await findExpiredCandidates(input.now, input.limit, input.excludeIds ?? [])
  const result: PurgeExpiredResult = { purged: [], failed: [] }

  for (const candidate of candidates) {
    try {
      const storagePaths = await purgeExpiredOne(candidate, input.now)
      if (storagePaths === null) {
        result.failed.push({ ...candidate, error: "PURGA_RECUSADA" })
        continue
      }
      result.purged.push({ ...candidate, storagePaths })
    } catch (error) {
      const code = safeErrorCode(error)
      console.error("[LeadDeletion]", JSON.stringify({ event: "purge_failed", table: candidate.table, leadId: candidate.id, error: code }))
      result.failed.push({ ...candidate, error: code })
    }
  }
  return result
}

/** Devolve os caminhos de storage quando purgou; null quando o banco recusou a purga. */
async function purgeExpiredOne(candidate: ExpiredCandidate, now: Date): Promise<string[] | null> {
  return prisma.$transaction(async (tx): Promise<string[] | null> => {
    await setLeadAuditContext(tx, { actorProfileId: null, source: "cron" })
    const storagePaths = candidate.table === LEAD_TABLE ? await readStoragePaths(tx, candidate.id) : []

    const purged = await callPurgeFunction(tx, candidate.table, candidate.id, null, "expired")
    if (!purged) return null
    if (candidate.table === LEAD_TABLE) await enqueueLeadFilePurges(tx, { leadId: candidate.id, paths: storagePaths, now })
    return storagePaths
  }, LEAD_DELETION_TX_OPTIONS)
}

async function findExpiredCandidates(now: Date, limit: number, excludeIds: string[]): Promise<ExpiredCandidate[]> {
  const candidates: ExpiredCandidate[] = []
  for (const table of EXPIRED_BATCH_ORDER) {
    const remaining = limit - candidates.length
    if (remaining <= 0) break
    const rows = await selectExpiredIds(table, now, remaining, excludeIds)
    candidates.push(...rows.map((id) => ({ id, table })))
  }
  return candidates
}

async function selectExpiredIds(table: LeadDeletionTable, now: Date, limit: number, excludeIds: string[]): Promise<string[]> {
  const rows = table === LEAD_TABLE
    ? await prisma.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM corretor_studio_leads
         WHERE "deletedAt" IS NOT NULL AND "purgeAfter" <= ${now}
           AND NOT (id = ANY(${excludeIds}::uuid[]))
         ORDER BY "purgeAfter", id
         LIMIT ${limit}`
    // Lead com adesão nunca é purgável (a função do banco recusa): fica de fora da seleção.
    : await prisma.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM backoffice_leads
         WHERE "deletedAt" IS NOT NULL AND "purgeAfter" <= ${now}
           AND NOT (id = ANY(${excludeIds}::uuid[]))
           AND NOT EXISTS (SELECT 1 FROM backoffice_adhesions ad WHERE ad."leadId" = backoffice_leads.id)
         ORDER BY "purgeAfter", id
         LIMIT ${limit}`
  return rows.map((row) => row.id)
}
