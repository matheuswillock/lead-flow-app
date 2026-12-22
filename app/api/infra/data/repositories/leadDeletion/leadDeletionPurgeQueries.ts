import { LEAD_DELETION_SERIES_RESET_MS, LEAD_DELETION_WINDOW_MS } from "@/lib/leads/lead-deletion-policy"
import type { LeadDeletionTable } from "./ILeadDeletionRepository"
import type { Tx } from "./leadDeletionGuardStore"

/**
 * Caminhos de storage do lead (anexos e contrato finalizado). Lidos ANTES da purga, porque
 * depois dela as linhas somem. O bucket é o mesmo para os dois (STORAGE_BUCKETS.LEAD_ATTACHMENTS).
 */
export async function readStoragePaths(tx: Tx, leadId: string): Promise<string[]> {
  const rows = await tx.$queryRaw<{ path: string }[]>`
    SELECT a."storagePath" AS path
      FROM corretor_studio_lead_attachments a
     WHERE a."leadId" = ${leadId}::uuid AND a."storagePath" <> ''
    UNION
    SELECT f."contractStoragePath" AS path
      FROM corretor_studio_lead_finalized f
     WHERE f."leadId" = ${leadId}::uuid AND f."contractStoragePath" IS NOT NULL`
  return rows.map((row) => row.path)
}

/**
 * Chama a função de purga do banco. Ela trava a linha, confere prazo/autor e devolve false sem
 * apagar nada quando a purga não deve ocorrer.
 */
export async function callPurgeFunction(
  tx: Tx,
  table: LeadDeletionTable,
  leadId: string,
  actorProfileId: string | null,
  reason: "expired" | "manual",
): Promise<boolean> {
  const rows = await tx.$queryRaw<{ purged: boolean }[]>`
    SELECT public.purge_deleted_lead(${table}, ${leadId}::uuid, ${actorProfileId}::uuid, ${reason}) AS purged`
  return rows[0]?.purged === true
}

/**
 * Marca como exclusão definitiva o lead que já está no relatório de uma série. A linha NÃO sai do
 * snapshot: sem ela, purgar os leads entre as séries os esconderia do alerta. Os dados pessoais saem
 * no fim do ciclo (sweepExpiredRetention) ou quando as entregas do alerta terminam.
 */
export async function markPurgedInRetainedSnapshots(tx: Tx, teamId: string, leadId: string): Promise<void> {
  await tx.$executeRaw`
    UPDATE corretor_studio_lead_deletion_bursts b
       SET snapshot = (
         SELECT jsonb_agg(
                  CASE WHEN item.value->>'leadId' = ${leadId}
                       THEN jsonb_set(item.value, '{kind}', '"purge"'::jsonb)
                       ELSE item.value END
                  ORDER BY item.position)
           FROM jsonb_array_elements(b.snapshot) WITH ORDINALITY AS item(value, position)
       )
     WHERE b."teamId" = ${teamId}::uuid
       AND b.snapshot IS NOT NULL
       AND b."leadIds" @> ARRAY[${leadId}::uuid]`
}

/**
 * Varredura diária de retenção: tira da janela as exclusões de mais de 5 minutos e zera o snapshot
 * de séries cujo ciclo já terminou (fim da última pausa + 60 min, sem alerta).
 */
export async function sweepExpiredRetention(tx: Tx, now: Date): Promise<void> {
  const windowCutoff = new Date(now.getTime() - LEAD_DELETION_WINDOW_MS)
  const cycleCutoff = new Date(now.getTime() - LEAD_DELETION_SERIES_RESET_MS)

  await tx.$executeRaw`
    UPDATE corretor_studio_lead_deletion_guards g
       SET "recentDeletions" = (
         SELECT coalesce(jsonb_agg(e), '[]'::jsonb)
           FROM jsonb_array_elements(g."recentDeletions") e
          WHERE (e->>'at')::timestamptz > ${windowCutoff}
       )
     WHERE EXISTS (
       SELECT 1 FROM jsonb_array_elements(g."recentDeletions") e
        WHERE (e->>'at')::timestamptz <= ${windowCutoff}
     )`

  await tx.$executeRaw`
    UPDATE corretor_studio_lead_deletion_bursts
       SET snapshot = NULL
     WHERE snapshot IS NOT NULL
       AND "alertTriggered" = false
       AND "pausedUntil" <= ${cycleCutoff}`
}
