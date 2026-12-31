import { LEAD_DELETION_SERIES_RESET_MS, LEAD_DELETION_WINDOW_MS } from "@/lib/leads/lead-deletion-policy"
import { STORAGE_BUCKETS } from "@/lib/supabase/storage"
import type { LeadDeletionTable } from "./ILeadDeletionRepository"
import type { Tx } from "./leadDeletionGuardStore"
import { conversationMediaPath } from "@/lib/whatsapp-studio/anonymized-conversation"

export type LeadStoredFile = { bucket: string; path: string }

/**
 * Enfileira, na mesma transação da purga, os arquivos do lead que nenhum outro lead usa: mesclagem e
 * cópia podem apontar para o mesmo caminho, e apagá-lo tiraria o arquivo do lead que ficou.
 * Chamar só depois de a purga ser confirmada, com os arquivos lidos antes dela.
 */
export async function enqueueLeadFilePurges(
  tx: Tx,
  input: { leadId: string; files: LeadStoredFile[]; now: Date },
): Promise<void> {
  if (input.files.length === 0) return
  await tx.$executeRaw`
    INSERT INTO corretor_studio_lead_file_purges (id, "leadId", bucket, path, attempts, "nextAttemptAt", "createdAt")
    SELECT gen_random_uuid(), ${input.leadId}::uuid, candidate.bucket, candidate.path,
           0, ${input.now}, ${input.now}
      FROM (SELECT DISTINCT file.bucket, file.path
              FROM unnest(${input.files.map((file) => file.bucket)}::text[], ${input.files.map((file) => file.path)}::text[])
                AS file(bucket, path)) AS candidate
     WHERE NOT EXISTS (
             SELECT 1 FROM corretor_studio_lead_attachments a
              WHERE a."storagePath" = candidate.path AND a."leadId" <> ${input.leadId}::uuid)
       AND NOT EXISTS (
             SELECT 1 FROM corretor_studio_lead_finalized f
              WHERE f."contractStoragePath" = candidate.path AND f."leadId" <> ${input.leadId}::uuid)
    ON CONFLICT (bucket, path) DO NOTHING`
}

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
 * Arquivos a apagar com o lead: anexos, contrato e a mídia das conversas que são só dele. A regra de
 * quais conversas entram é a mesma função que a purga usa para anonimizá-las. Ler ANTES da purga.
 */
export async function readLeadFiles(tx: Tx, leadId: string): Promise<LeadStoredFile[]> {
  const attachments = await readStoragePaths(tx, leadId)
  const media = await tx.$queryRaw<{ teamId: string; conversationId: string; mediaUrl: string }[]>`
    SELECT m."teamId"::text AS "teamId", m."conversationId"::text AS "conversationId", m."mediaUrl" AS "mediaUrl"
      FROM whatsapp_studio_messages m
     WHERE m."conversationId" IN (SELECT public.lead_exclusive_conversation_ids(${leadId}::uuid))
       AND m."mediaUrl" IS NOT NULL`
  const mediaPaths = media.map(conversationMediaPath).filter((path): path is string => path !== null)
  return [
    ...attachments.map((path) => ({ bucket: STORAGE_BUCKETS.LEAD_ATTACHMENTS, path })),
    ...mediaPaths.map((path) => ({ bucket: STORAGE_BUCKETS.WHATSAPP_MEDIA, path })),
  ]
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

  // Snapshot sai quando o ciclo terminou e nenhuma entrega do alerta ainda está em andamento.
  // Rajada com alerta sem destinatário (sem entregas) também sai: não guarda dados pessoais para sempre.
  await tx.$executeRaw`
    UPDATE corretor_studio_lead_deletion_bursts b
       SET snapshot = NULL
     WHERE b.snapshot IS NOT NULL
       AND b."pausedUntil" <= ${cycleCutoff}
       AND NOT EXISTS (
         SELECT 1 FROM corretor_studio_lead_deletion_alert_deliveries d
          WHERE d."burstId" = b.id AND d.status IN ('pending', 'sending'))`
}
