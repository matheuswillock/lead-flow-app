import { prisma } from "@/app/api/infra/data/prisma"
import { setLeadAuditContext } from "@/lib/leads/lead-audit-context"
import { LeadRestoreTeamDeletedError } from "@/lib/leads/lead-restore-errors"
import type { RestoreInput, RestoreResult } from "./ILeadDeletionRepository"
import { LEAD_DELETION_TX_OPTIONS, type Tx } from "./leadDeletionGuardStore"
import {
  findOpenLeadWithCnpj,
  findOpenLeadWithEmail,
  isOpenLeadStatus,
  latestExclusionEvent,
  lockBackofficeLeadInTrash,
  lockLead,
  unmarkLeadDeleted,
  type LeadRecord,
} from "./leadDeletionLeadQueries"
import { isUniqueViolation, uniqueViolationField } from "./leadDeletionErrors"

/**
 * Tira o lead da lixeira. Lead mesclado não volta (a mesclagem é definitiva). Conflito de e-mail ou
 * CNPJ com lead aberto do mesmo time devolve `conflict`, usando as mesmas regras do índice único parcial.
 * Time excluído lança `LeadRestoreTeamDeletedError`, porque o resultado não tem esse caso.
 */
export async function restoreDeletedLead(input: RestoreInput): Promise<RestoreResult> {
  try {
    return await prisma.$transaction((tx) => restoreInTransaction(tx, input), LEAD_DELETION_TX_OPTIONS)
  } catch (error) {
    // Corrida: outro lead abriu o mesmo e-mail/CNPJ entre a checagem e o UPDATE.
    if (isUniqueViolation(error)) {
      return { status: "conflict", field: uniqueViolationField(error), conflictingLeadId: null }
    }
    throw error
  }
}

async function restoreInTransaction(tx: Tx, input: RestoreInput): Promise<RestoreResult> {
  const now = new Date()
  const audit = { actorProfileId: input.actorProfileId, source: input.source }

  if (input.teamId === null) {
    if (!(await lockBackofficeLeadInTrash(tx, input.leadId))) return { status: "not_found" }
    await setLeadAuditContext(tx, audit)
    await unmarkLeadDeleted(tx, input.leadId, null, now)
    return { status: "restored" }
  }

  const lead = await lockLead(tx, input.leadId, input.teamId, true)
  if (!lead) return { status: "not_found" }
  if ((await latestExclusionEvent(tx, lead.id)) === "MERGE") return { status: "merged" }
  if (await isTeamDeleted(tx, input.teamId)) throw new LeadRestoreTeamDeletedError()

  const conflict = await findRestoreConflict(tx, lead)
  if (conflict) return conflict

  await setLeadAuditContext(tx, audit)
  await unmarkLeadDeleted(tx, lead.id, input.teamId, now)
  return { status: "restored" }
}

async function isTeamDeleted(tx: Tx, teamId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ deleted: boolean }[]>`
    SELECT ("deletedAt" IS NOT NULL) AS deleted
      FROM corretor_studio_teams
     WHERE id = ${teamId}::uuid`
  return rows[0]?.deleted === true
}

async function findRestoreConflict(tx: Tx, lead: LeadRecord): Promise<RestoreResult | null> {
  if (!isOpenLeadStatus(lead.status)) return null

  if (lead.email) {
    const conflictingLeadId = await findOpenLeadWithEmail(tx, {
      teamId: lead.teamId,
      leadId: lead.id,
      email: lead.email,
    })
    if (conflictingLeadId) return { status: "conflict", field: "email", conflictingLeadId }
  }

  if (lead.cnpj) {
    const conflictingLeadId = await findOpenLeadWithCnpj(tx, {
      teamId: lead.teamId,
      leadId: lead.id,
      cnpj: lead.cnpj,
    })
    if (conflictingLeadId) return { status: "conflict", field: "cnpj", conflictingLeadId }
  }

  return null
}
