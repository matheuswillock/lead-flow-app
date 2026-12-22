import { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type { DeletedLeadListQuery, DeletedLeadListResult, DeletedLeadRow } from "./ILeadDeletionRepository"

const DAY_MS = 86_400_000

/** Colunas ordenáveis. Qualquer outro valor cai no padrão: nunca vai texto do cliente para o SQL. */
const SORT_COLUMNS: Record<DeletedLeadListQuery["sort"], string> = {
  deletedAt: 'l."deletedAt"',
  purgeAfter: 'l."purgeAfter"',
}

/**
 * Lista da lixeira. Paginação, ordenação e filtros no banco. Nomes de SDR, closer e autor vêm
 * no mesmo SELECT (sem N+1). A origem é a da linha de auditoria da exclusão.
 * Todo valor do cliente entra como parâmetro; só nomes de coluna e direção vêm de lista fixa.
 */
export async function listDeletedLeads(query: DeletedLeadListQuery): Promise<DeletedLeadListResult> {
  const from = buildFrom()
  const where = buildWhere(query)
  const sortColumn = SORT_COLUMNS[query.sort] ?? SORT_COLUMNS.deletedAt
  const direction = query.dir === "asc" ? Prisma.raw("ASC") : Prisma.raw("DESC")
  const offset = (query.page - 1) * query.pageSize

  const [rows, totals] = await Promise.all([
    prisma.$queryRaw<DeletedLeadRow[]>`
      SELECT l.id::text AS id, l."teamId"::text AS "teamId", l."leadCode" AS "leadCode", l.name, l.phone, l.email,
             l.status::text AS status, l."deletedAt" AS "deletedAt", l."purgeAfter" AS "purgeAfter",
             l."deletedByProfileId"::text AS "deletedByProfileId",
             COALESCE(deleter."fullName", deleter.email) AS "deletedByName",
             COALESCE(sdr."fullName", sdr.email) AS "sdrName",
             COALESCE(closer."fullName", closer.email) AS "closerName",
             origin.source AS source
        ${from}
        ${where}
       ORDER BY ${Prisma.raw(sortColumn)} ${direction} NULLS LAST, l.id ${direction}
       LIMIT ${query.pageSize} OFFSET ${offset}`,
    prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${from} ${where}`,
  ])

  return { items: rows, total: totals[0]?.total ?? 0 }
}

/** Origem da exclusão: última linha SOFT_DELETE ou MERGE do lead. */
function buildFrom(): Prisma.Sql {
  return Prisma.sql`
    FROM corretor_studio_leads l
    LEFT JOIN corretor_studio_profiles deleter ON deleter.id = l."deletedByProfileId"
    LEFT JOIN corretor_studio_profiles sdr ON sdr.id = l."assignedTo"
    LEFT JOIN corretor_studio_profiles closer ON closer.id = l."closerId"
    LEFT JOIN LATERAL (
      SELECT a.metadata->>'source' AS source
        FROM corretor_studio_audit_logs a
       WHERE a."entityType"::text = 'LEAD'
         AND a."entityId" = l.id
         AND a.metadata->>'event' IN ('SOFT_DELETE', 'MERGE')
       ORDER BY a."createdAt" DESC, a.id DESC
       LIMIT 1
    ) origin ON true`
}

function buildWhere(query: DeletedLeadListQuery): Prisma.Sql {
  const conditions: Prisma.Sql[] = [Prisma.sql`l."deletedAt" IS NOT NULL`]
  const now = query.now ?? new Date()

  if (query.teamId) conditions.push(Prisma.sql`l."teamId" = ${query.teamId}::uuid`)
  if (query.masterProfileId) {
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1 FROM corretor_studio_teams t
       WHERE t.id = l."teamId" AND t."masterId" = ${query.masterProfileId}::uuid
    )`)
  }
  const term = query.q?.trim()
  if (term) {
    const pattern = `%${escapeLikePattern(term)}%`
    conditions.push(Prisma.sql`(
      l.name ILIKE ${pattern} OR l."leadCode" ILIKE ${pattern}
      OR l.email ILIKE ${pattern} OR l.phone ILIKE ${pattern}
    )`)
  }
  if (query.from) conditions.push(Prisma.sql`l."deletedAt" >= ${query.from}`)
  if (query.to) conditions.push(Prisma.sql`l."deletedAt" <= ${query.to}`)
  if (query.deletedBy) conditions.push(Prisma.sql`l."deletedByProfileId" = ${query.deletedBy}::uuid`)
  if (query.sdr) conditions.push(Prisma.sql`l."assignedTo" = ${query.sdr}::uuid`)
  if (query.closer) conditions.push(Prisma.sql`l."closerId" = ${query.closer}::uuid`)
  if (query.status) conditions.push(Prisma.sql`l.status::text = ${query.status}`)
  if (query.source) conditions.push(Prisma.sql`origin.source = ${query.source}`)
  if (query.expiresInDays !== null && query.expiresInDays !== undefined) {
    conditions.push(Prisma.sql`l."purgeAfter" <= ${new Date(now.getTime() + query.expiresInDays * DAY_MS)}`)
  }

  return Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`
}

/** Escapa curinga do LIKE (barra é o escape padrão do Postgres). */
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}
