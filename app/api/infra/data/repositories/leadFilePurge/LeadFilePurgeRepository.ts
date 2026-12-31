import { prisma } from "@/app/api/infra/data/prisma"
import type { ILeadFilePurgeRepository, LeadFilePurgeItem } from "./ILeadFilePurgeRepository"

class LeadFilePurgeRepository implements ILeadFilePurgeRepository {
  async claimDue(input: { now: Date; leaseUntil: Date; limit: number; leadId?: string }): Promise<LeadFilePurgeItem[]> {
    const leadId = input.leadId ?? null
    return prisma.$queryRaw<LeadFilePurgeItem[]>`
      UPDATE corretor_studio_lead_file_purges p
         SET "nextAttemptAt" = ${input.leaseUntil}
       WHERE p.id IN (
         SELECT q.id
           FROM corretor_studio_lead_file_purges q
          WHERE q."nextAttemptAt" <= ${input.now}
            AND (${leadId}::uuid IS NULL OR q."leadId" = ${leadId}::uuid)
          ORDER BY q."nextAttemptAt", q.id
          LIMIT ${input.limit}
          FOR UPDATE SKIP LOCKED)
      RETURNING p.id::text AS id, p."leadId"::text AS "leadId", p.bucket, p.path, p.attempts`
  }

  async markRemoved(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    await prisma.$executeRaw`
      DELETE FROM corretor_studio_lead_file_purges WHERE id = ANY(${ids}::uuid[])`
  }

  async markFailed(input: { id: string; error: string; nextAttemptAt: Date }): Promise<void> {
    await prisma.$executeRaw`
      UPDATE corretor_studio_lead_file_purges
         SET attempts = attempts + 1,
             "lastError" = ${input.error},
             "nextAttemptAt" = ${input.nextAttemptAt}
       WHERE id = ${input.id}::uuid`
  }
}

export const leadFilePurgeRepository: ILeadFilePurgeRepository = new LeadFilePurgeRepository()
