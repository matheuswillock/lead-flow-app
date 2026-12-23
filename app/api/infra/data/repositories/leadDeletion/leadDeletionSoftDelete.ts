import { prisma } from "@/app/api/infra/data/prisma"
import { setLeadAuditContext } from "@/lib/leads/lead-audit-context"
import { evaluateLeadDeletion } from "@/lib/leads/lead-deletion-policy"
import type { SoftDeleteInput, SoftDeleteResult } from "./ILeadDeletionRepository"
import {
  LEAD_DELETION_TX_OPTIONS,
  lockDeletionGuard,
  toStoredDeletion,
} from "./leadDeletionGuardStore"
import { lockLead, markLeadDeleted, profileDisplayName, snapshotRowOf } from "./leadDeletionLeadQueries"
import { recordDeletion } from "./leadDeletionSeries"

/**
 * Lixeira: o lead continua no banco com deletedAt e purgeAfter. Conta para a trava do time.
 * Lead inexistente ou de outro time não conta; exclusão pausada não altera nada.
 */
export async function softDeleteLead(input: SoftDeleteInput): Promise<SoftDeleteResult> {
  const now = input.now ?? new Date()

  return prisma.$transaction(async (tx): Promise<SoftDeleteResult> => {
    const window = await lockDeletionGuard(tx, input.teamId, now)
    const lead = await lockLead(tx, input.leadId, input.teamId, false)
    if (!lead) return { status: "not_found" }

    const decision = evaluateLeadDeletion(window.state, now)
    if (decision.status === "paused") {
      return { status: "paused", pausedUntil: decision.pausedUntil, retryAfterSeconds: decision.retryAfterSeconds }
    }

    const deletedByName = await profileDisplayName(tx, input.actorProfileId)
    await setLeadAuditContext(tx, {
      actorProfileId: input.actorProfileId,
      source: input.source,
      metadata: input.reason ? { reason: input.reason } : undefined,
    })

    const purgeAfter = await markLeadDeleted(tx, {
      leadId: lead.id,
      teamId: input.teamId,
      actorProfileId: input.actorProfileId,
      now,
    })
    if (!purgeAfter) return { status: "not_found" }

    const item = toStoredDeletion({
      at: now,
      leadId: lead.id,
      actorProfileId: input.actorProfileId,
      kind: "soft",
      snapshot: snapshotRowOf(lead, { kind: "soft", deletedAt: now, deletedByName }),
    })
    const series = await recordDeletion(tx, {
      teamId: input.teamId,
      actorProfileId: input.actorProfileId,
      now,
      window,
      decision,
      item,
    })

    return { status: "deleted", purgeAfter, series }
  }, LEAD_DELETION_TX_OPTIONS)
}
