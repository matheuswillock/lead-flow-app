import type { LeadDeletionSnapshotRow } from "@/lib/leads/lead-deletion-report"
import type { Tx } from "./leadDeletionGuardStore"

/**
 * Lead da lixeira ou ativo, lido com FOR UPDATE. Nomes de SDR e closer vêm no mesmo SQL (sem N+1).
 * SDR = responsável atual (`assignedTo`). Consultas de leads sempre filtram `deletedAt` explicitamente.
 */
export type LeadRecord = {
  id: string
  teamId: string
  leadCode: string
  name: string
  phone: string | null
  email: string | null
  cnpj: string | null
  status: string | null
  notes: string | null
  meetingDate: Date | null
  meetingLink: string | null
  createdAt: Date
  sdrName: string | null
  closerName: string | null
}

export async function lockLead(
  tx: Tx,
  leadId: string,
  teamId: string,
  inTrash: boolean,
): Promise<LeadRecord | null> {
  const rows = await tx.$queryRaw<LeadRecord[]>`
    SELECT l.id::text AS id, l."teamId"::text AS "teamId", l."leadCode", l.name, l.phone, l.email, l.cnpj,
           l.status::text AS status, l.notes, l."meetingDate", l."meetingLink", l."createdAt",
           COALESCE(sdr."fullName", sdr.email) AS "sdrName",
           COALESCE(closer."fullName", closer.email) AS "closerName"
      FROM corretor_studio_leads l
      LEFT JOIN corretor_studio_profiles sdr ON sdr.id = l."assignedTo"
      LEFT JOIN corretor_studio_profiles closer ON closer.id = l."closerId"
     WHERE l.id = ${leadId}::uuid
       AND l."teamId" = ${teamId}::uuid
       AND (l."deletedAt" IS NOT NULL) = ${inTrash}
       FOR UPDATE OF l`
  return rows[0] ?? null
}

/** Marca o lead como excluído. O trigger grava purgeAfter = deletedAt + 30 dias. */
export async function markLeadDeleted(
  tx: Tx,
  input: { leadId: string; teamId: string; actorProfileId: string; now: Date },
): Promise<Date | null> {
  const rows = await tx.$queryRaw<{ purgeAfter: Date | null }[]>`
    UPDATE corretor_studio_leads
       SET "deletedAt" = ${input.now},
           "deletedByProfileId" = ${input.actorProfileId}::uuid,
           "updatedAt" = ${input.now}
     WHERE id = ${input.leadId}::uuid
       AND "teamId" = ${input.teamId}::uuid
       AND "deletedAt" IS NULL
    RETURNING "purgeAfter"`
  return rows[0]?.purgeAfter ?? null
}

/** Tira o lead da lixeira. O trigger zera purgeAfter e o autor da exclusão. */
export async function unmarkLeadDeleted(tx: Tx, leadId: string, teamId: string | null, now: Date): Promise<number> {
  if (teamId === null) {
    return tx.$executeRaw`
      UPDATE backoffice_leads
         SET "deletedAt" = NULL, "updatedAt" = ${now}
       WHERE id = ${leadId}::uuid AND "deletedAt" IS NOT NULL`
  }
  return tx.$executeRaw`
    UPDATE corretor_studio_leads
       SET "deletedAt" = NULL, "updatedAt" = ${now}
     WHERE id = ${leadId}::uuid AND "teamId" = ${teamId}::uuid AND "deletedAt" IS NOT NULL`
}

/** Sem `purgeAfter`, o lead já foi anonimizado (tinha adesão): não há o que restaurar. */
export async function lockBackofficeLeadInTrash(tx: Tx, leadId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id::text AS id FROM backoffice_leads
     WHERE id = ${leadId}::uuid AND "deletedAt" IS NOT NULL AND "purgeAfter" IS NOT NULL
       FOR UPDATE`
  return rows.length > 0
}

/** Evento de exclusão mais recente do lead (SOFT_DELETE ou MERGE). Mesclado = o mais recente é MERGE. */
export async function latestExclusionEvent(tx: Tx, leadId: string): Promise<string | null> {
  const rows = await tx.$queryRaw<{ event: string | null }[]>`
    SELECT a.metadata->>'event' AS event
      FROM corretor_studio_audit_logs a
     WHERE a."entityType"::text = 'LEAD'
       AND a."entityId" = ${leadId}::uuid
       AND a.metadata->>'event' IN ('SOFT_DELETE', 'MERGE')
     ORDER BY a."createdAt" DESC, a.id DESC
     LIMIT 1`
  return rows[0]?.event ?? null
}

/** Quem executa a ação, para o relatório. Sem perfil encontrado, rótulo genérico. */
export async function profileDisplayName(tx: Tx, profileId: string): Promise<string> {
  const rows = await tx.$queryRaw<{ name: string }[]>`
    SELECT COALESCE("fullName", email) AS name
      FROM corretor_studio_profiles
     WHERE id = ${profileId}::uuid`
  return rows[0]?.name ?? "Usuário"
}

export function snapshotRowOf(
  lead: LeadRecord,
  input: { kind: "soft" | "purge"; deletedAt: Date; deletedByName: string },
): LeadDeletionSnapshotRow {
  return {
    leadId: lead.id,
    leadCode: lead.leadCode,
    name: lead.name,
    phone: lead.phone,
    email: lead.email,
    status: lead.status ?? "",
    sdrName: lead.sdrName,
    closerName: lead.closerName,
    meetingDate: lead.meetingDate ? lead.meetingDate.toISOString() : null,
    meetingLink: lead.meetingLink,
    notes: lead.notes,
    createdAt: lead.createdAt.toISOString(),
    deletedByName: input.deletedByName,
    deletedAt: input.deletedAt.toISOString(),
    kind: input.kind,
  }
}

/** Status que entram no índice único parcial de e-mail/CNPJ (migration D41). */
export function isOpenLeadStatus(status: string | null): boolean {
  return status === null || status === "new_opportunity" || status === "scheduled"
}

export async function findOpenLeadWithEmail(
  tx: Tx,
  input: { teamId: string; leadId: string; email: string },
): Promise<string | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id::text AS id FROM corretor_studio_leads
     WHERE "teamId" = ${input.teamId}::uuid
       AND id <> ${input.leadId}::uuid
       AND "deletedAt" IS NULL
       AND (status IS NULL OR status IN ('new_opportunity', 'scheduled'))
       AND email = ${input.email}
     LIMIT 1`
  return rows[0]?.id ?? null
}

export async function findOpenLeadWithCnpj(
  tx: Tx,
  input: { teamId: string; leadId: string; cnpj: string },
): Promise<string | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id::text AS id FROM corretor_studio_leads
     WHERE "teamId" = ${input.teamId}::uuid
       AND id <> ${input.leadId}::uuid
       AND "deletedAt" IS NULL
       AND (status IS NULL OR status IN ('new_opportunity', 'scheduled'))
       AND cnpj = ${input.cnpj}
     LIMIT 1`
  return rows[0]?.id ?? null
}
