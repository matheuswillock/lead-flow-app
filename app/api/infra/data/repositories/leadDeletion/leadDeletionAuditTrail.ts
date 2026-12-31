import { prisma } from "@/app/api/infra/data/prisma"
import type { LeadAuditTrailItem } from "./ILeadDeletionRepository"

/** Trilha de um lead, do mais recente para o mais antigo. Com teamId, só linhas desse time. */
export async function getLeadAuditTrail(input: { leadId: string; teamId: string | null }): Promise<LeadAuditTrailItem[]> {
  const rows = await prisma.$queryRaw<LeadAuditTrailRow[]>`
    SELECT a.id::text AS id, a.action::text AS action, a."actorProfileId"::text AS "actorProfileId",
           a.before, a.after, a.metadata, a."createdAt" AS "createdAt",
           a.metadata->>'event' AS event,
           a.metadata->>'actorName' AS "actorName",
           a.metadata->>'source' AS source
      FROM corretor_studio_audit_logs a
     WHERE a."entityType"::text = 'LEAD'
       AND a."entityId" = ${input.leadId}::uuid
       AND (${input.teamId}::text IS NULL OR a.metadata->>'teamId' = ${input.teamId})
     ORDER BY a."createdAt" DESC, a.id DESC`
  return rows
}

type LeadAuditTrailRow = LeadAuditTrailItem
