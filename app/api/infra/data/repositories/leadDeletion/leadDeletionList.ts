import { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type {
  DeletedLeadFilterOption,
  DeletedLeadFilterOptions,
  DeletedLeadKind,
  DeletedLeadListQuery,
  DeletedLeadListResult,
  DeletedLeadListScope,
  DeletedLeadRow,
} from "./ILeadDeletionRepository"

/** Colunas ordenáveis. Só estes dois nomes entram no SQL; o cliente nunca escolhe a coluna em texto. */
const SORT_COLUMNS: Record<DeletedLeadListQuery["sort"], Prisma.Sql> = {
  deletedAt: Prisma.raw('d."deletedAt"'),
  purgeAfter: Prisma.raw('d."purgeAfter"'),
}

const OPTIONS_LIMIT = 500

/**
 * Lixeira de leads: estúdio, backoffice ou ambos, num único SELECT. Filtros, ordenação e paginação
 * acontecem no banco sobre a união das duas tabelas. Nomes de SDR, closer, autor, time e a origem
 * da exclusão vêm do mesmo SELECT (sem N+1). Todo valor do cliente entra como parâmetro.
 */
export async function listDeletedLeads(query: DeletedLeadListQuery): Promise<DeletedLeadListResult> {
  const union = buildDeletedRowsUnion(query.scope)
  const where = buildWhere(query)
  const direction = query.dir === "asc" ? Prisma.raw("ASC") : Prisma.raw("DESC")
  const offset = (query.page - 1) * query.pageSize

  const [items, totals, deletedBy, sdr, closer] = await Promise.all([
    prisma.$queryRaw<DeletedLeadRow[]>`
      SELECT d.*
        FROM (${union}) AS d
        ${where}
       ORDER BY ${SORT_COLUMNS[query.sort]} ${direction} NULLS LAST, d.id ${direction}
       LIMIT ${query.pageSize} OFFSET ${offset}`,
    prisma.$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS total FROM (${union}) AS d ${where}`,
    listFilterOptions(union, "deletedByProfileId", "deletedByName", "deletedByAvatarUrl"),
    listFilterOptions(union, "sdrProfileId", "sdrName", "sdrAvatarUrl"),
    listFilterOptions(union, "closerProfileId", "closerName", "closerAvatarUrl"),
  ])

  const options: DeletedLeadFilterOptions = { deletedBy, sdr, closer }
  return { items, total: totals[0]?.total ?? 0, options }
}

/** Perfis que aparecem no escopo, com nome. Uma consulta por filtro, todas pequenas (DISTINCT). */
async function listFilterOptions(
  union: Prisma.Sql,
  idColumn: string,
  nameColumn: string,
  avatarColumn: string,
): Promise<DeletedLeadFilterOption[]> {
  const id = Prisma.raw(`d."${idColumn}"`)
  const name = Prisma.raw(`d."${nameColumn}"`)
  const avatar = Prisma.raw(`d."${avatarColumn}"`)
  const rows = await prisma.$queryRaw<DeletedLeadFilterOption[]>`
    SELECT ${id} AS id, COALESCE(MIN(${name}), 'Usuário') AS name, MIN(${avatar}) AS "avatarUrl"
      FROM (${union}) AS d
     WHERE ${id} IS NOT NULL
     GROUP BY ${id}
     ORDER BY COALESCE(MIN(${name}), 'Usuário') ASC, ${id} ASC
     LIMIT ${OPTIONS_LIMIT}`
  return rows
}

/** Uma `SELECT` por tabela de origem, com as mesmas colunas, unidas por UNION ALL. */
function buildDeletedRowsUnion(scope: DeletedLeadListScope): Prisma.Sql {
  const branches = branchesOf(scope).map(branchSql)
  return Prisma.join(branches, " UNION ALL ")
}

type LeadBranch = { kind: DeletedLeadKind; teamId: string | null; masterId: string | null }

function branchesOf(scope: DeletedLeadListScope): LeadBranch[] {
  if (scope.kind === "team") return [{ kind: "studio", teamId: scope.teamId, masterId: null }]
  return scope.leadKinds.map((kind) => ({
    kind,
    teamId: null,
    masterId: kind === "studio" ? (scope.masterId ?? null) : null,
  }))
}

function branchSql(branch: LeadBranch): Prisma.Sql {
  return branch.kind === "studio" ? studioBranch(branch) : backofficeBranch()
}

/**
 * Último evento de exclusão do lead (SOFT_DELETE ou MERGE): origem, se foi mesclagem e o alvo.
 * Lateral por linha: uma leitura de auditoria por lead, sem consulta por item.
 * `leadIdColumn` é uma coluna fixa do código (`l.id` ou `b.id`), nunca um valor do cliente.
 */
function latestExclusionLateral(leadIdColumn: "l.id" | "b.id"): Prisma.Sql {
  return Prisma.sql`
    LEFT JOIN LATERAL (
      SELECT a.metadata->>'source' AS source,
             a.metadata->>'event' AS event,
             a.metadata->>'mergedIntoLeadId' AS "mergedIntoLeadId"
        FROM corretor_studio_audit_logs a
       WHERE a."entityType"::text = 'LEAD'
         AND a."entityId" = ${Prisma.raw(leadIdColumn)}
         AND a.metadata->>'event' IN ('SOFT_DELETE', 'MERGE')
       ORDER BY a."createdAt" DESC, a.id DESC
       LIMIT 1
    ) origin ON true`
}

/**
 * Leads de estúdio. `masterId` restringe aos times desse cliente (incluindo os excluídos: o
 * subselect não filtra `deletedAt`). O valor entra como parâmetro, nunca como texto do SQL.
 */
function studioBranch({ teamId, masterId }: { teamId: string | null; masterId: string | null }): Prisma.Sql {
  const teamFilter = teamId ? Prisma.sql`AND l."teamId" = ${teamId}::uuid` : Prisma.empty
  const clientFilter = masterId
    ? Prisma.sql`AND l."teamId" IN (SELECT ct.id FROM corretor_studio_teams ct WHERE ct."masterId" = ${masterId}::uuid)`
    : Prisma.empty
  return Prisma.sql`
    SELECT 'studio'::text AS kind,
           l.id::text AS id,
           l."teamId"::text AS "teamId",
           t.name AS "teamName",
           (t."deletedAt" IS NOT NULL) AS "teamDeleted",
           l."leadCode" AS "leadCode",
           l.name AS name,
           l.phone AS phone,
           l.email AS email,
           l.status::text AS status,
           l."deletedAt" AS "deletedAt",
           l."purgeAfter" AS "purgeAfter",
           l."deletedByProfileId"::text AS "deletedByProfileId",
           COALESCE(deleter."fullName", deleter.email) AS "deletedByName",
           deleter."profileIconUrl" AS "deletedByAvatarUrl",
           l."assignedTo"::text AS "sdrProfileId",
           COALESCE(sdr."fullName", sdr.email) AS "sdrName",
           sdr."profileIconUrl" AS "sdrAvatarUrl",
           l."closerId"::text AS "closerProfileId",
           COALESCE(closer."fullName", closer.email) AS "closerName",
           closer."profileIconUrl" AS "closerAvatarUrl",
           origin.source AS source,
           COALESCE(origin.event = 'MERGE', false) AS merged,
           origin."mergedIntoLeadId" AS "mergedIntoLeadId",
           target."leadCode" AS "mergedIntoLeadCode"
      FROM corretor_studio_leads l
      JOIN corretor_studio_teams t ON t.id = l."teamId"
      LEFT JOIN corretor_studio_profiles deleter ON deleter.id = l."deletedByProfileId"
      LEFT JOIN corretor_studio_profiles sdr ON sdr.id = l."assignedTo"
      LEFT JOIN corretor_studio_profiles closer ON closer.id = l."closerId"
      ${latestExclusionLateral("l.id")}
      LEFT JOIN corretor_studio_leads target
        ON target.id::text = origin."mergedIntoLeadId" AND target."teamId" = l."teamId"
     WHERE l."deletedAt" IS NOT NULL
       ${teamFilter}
       ${clientFilter}`
}

/** Lead anonimizado (tinha adesão) fica sem `purgeAfter` e não aparece na lixeira. */
function backofficeBranch(): Prisma.Sql {
  return Prisma.sql`
    SELECT 'backoffice'::text AS kind,
           b.id::text AS id,
           NULL::text AS "teamId",
           NULL::text AS "teamName",
           false AS "teamDeleted",
           NULL::text AS "leadCode",
           b.name AS name,
           b.phone AS phone,
           b.email AS email,
           b.status::text AS status,
           b."deletedAt" AS "deletedAt",
           b."purgeAfter" AS "purgeAfter",
           b."deletedByProfileId"::text AS "deletedByProfileId",
           COALESCE(deleter."fullName", deleter.email) AS "deletedByName",
           deleter."profileIconUrl" AS "deletedByAvatarUrl",
           sdrProfile.id::text AS "sdrProfileId",
           COALESCE(sdrProfile."fullName", sdrProfile.email) AS "sdrName",
           sdrProfile."profileIconUrl" AS "sdrAvatarUrl",
           closerProfile.id::text AS "closerProfileId",
           COALESCE(closerProfile."fullName", closerProfile.email) AS "closerName",
           closerProfile."profileIconUrl" AS "closerAvatarUrl",
           origin.source AS source,
           false AS merged,
           NULL::text AS "mergedIntoLeadId",
           NULL::text AS "mergedIntoLeadCode"
      FROM backoffice_leads b
      LEFT JOIN corretor_studio_profiles deleter ON deleter.id = b."deletedByProfileId"
      LEFT JOIN backoffice_users sdrUser ON sdrUser.id = b."sdrBackofficeUserId"
      LEFT JOIN corretor_studio_profiles sdrProfile ON sdrProfile.id = sdrUser."profileId"
      LEFT JOIN backoffice_users closerUser ON closerUser.id = b."closerBackofficeUserId"
      LEFT JOIN corretor_studio_profiles closerProfile ON closerProfile.id = closerUser."profileId"
      ${latestExclusionLateral("b.id")}
     WHERE b."deletedAt" IS NOT NULL
       AND b."purgeAfter" IS NOT NULL`
}

/** Filtros sobre a união: mesmos nomes de coluna nas duas tabelas. */
function buildWhere(query: DeletedLeadListQuery): Prisma.Sql {
  const conditions: Prisma.Sql[] = []

  const term = query.q?.trim()
  if (term) {
    const pattern = `%${escapeLikePattern(term)}%`
    conditions.push(Prisma.sql`(
      d.name ILIKE ${pattern} OR d."leadCode" ILIKE ${pattern}
      OR d.email ILIKE ${pattern} OR d.phone ILIKE ${pattern}
    )`)
  }
  if (query.from) conditions.push(Prisma.sql`d."deletedAt" >= ${query.from}`)
  if (query.toExclusive) conditions.push(Prisma.sql`d."deletedAt" < ${query.toExclusive}`)
  if (query.deletedBy) conditions.push(Prisma.sql`d."deletedByProfileId" = ${query.deletedBy}`)
  if (query.sdr) conditions.push(Prisma.sql`d."sdrProfileId" = ${query.sdr}`)
  if (query.closer) conditions.push(Prisma.sql`d."closerProfileId" = ${query.closer}`)
  if (query.status) conditions.push(Prisma.sql`d.status = ${query.status}`)
  if (query.source) conditions.push(Prisma.sql`d.source = ${query.source}`)
  if (query.purgeBefore) conditions.push(Prisma.sql`d."purgeAfter" < ${query.purgeBefore}`)

  if (conditions.length === 0) return Prisma.empty
  return Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`
}

/** Escapa curinga do LIKE (barra é o escape padrão do Postgres). */
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}
