import { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"

/** Entrega presa em `sending` por mais tempo que isso foi abandonada por um processo que morreu. */
export const STALE_SENDING_MS = 10 * 60_000

export const EXHAUSTED_AFTER_STALE_MESSAGE = "Processo interrompido durante o envio; tentativas esgotadas"

export type ClaimedDeliveryRow = {
  id: string
  burstId: string
  teamId: string
  recipientProfileId: string | null
  recipientEmail: string
  attempts: number
  status: "pending" | "sending" | "sent" | "failed"
}

type ClaimInput = {
  now: Date
  limit: number
  maxAttempts: number
  burstId?: string
}

/**
 * Marca como `sending` as entregas devidas (pending com nextAttemptAt vencido, ou sending abandonada)
 * em uma única instrução. `FOR UPDATE SKIP LOCKED`: duas execuções simultâneas nunca pegam a mesma linha.
 * Uma `sending` abandonada que já esgotou as tentativas vira `failed` e não é devolvida.
 */
export async function claimDueDeliveries(input: ClaimInput): Promise<ClaimedDeliveryRow[]> {
  if (input.limit <= 0) return []

  const staleBefore = new Date(input.now.getTime() - STALE_SENDING_MS)
  const burstFilter = input.burstId
    ? Prisma.sql`AND d."burstId" = ${input.burstId}::uuid`
    : Prisma.empty
  const exhausted = Prisma.sql`d.status = 'sending' AND d.attempts >= ${input.maxAttempts}`

  return prisma.$transaction(async (tx) => {
    return tx.$queryRaw<ClaimedDeliveryRow[]>`
      WITH due AS (
        SELECT d.id
        FROM corretor_studio_lead_deletion_alert_deliveries d
        WHERE (
          (d.status = 'pending' AND d."nextAttemptAt" <= ${input.now})
          OR (d.status = 'sending' AND d."updatedAt" < ${staleBefore})
        )
        ${burstFilter}
        ORDER BY d."nextAttemptAt" ASC
        LIMIT ${input.limit}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE corretor_studio_lead_deletion_alert_deliveries d
      SET
        status = CASE WHEN ${exhausted} THEN 'failed'::"LeadDeletionAlertStatus" ELSE 'sending'::"LeadDeletionAlertStatus" END,
        attempts = CASE WHEN ${exhausted} THEN d.attempts ELSE d.attempts + 1 END,
        "lastError" = CASE WHEN ${exhausted} THEN ${EXHAUSTED_AFTER_STALE_MESSAGE} ELSE d."lastError" END,
        "updatedAt" = ${input.now}
      FROM due
      WHERE d.id = due.id
      RETURNING
        d.id,
        d."burstId" AS "burstId",
        d."teamId" AS "teamId",
        d."recipientProfileId" AS "recipientProfileId",
        d."recipientEmail" AS "recipientEmail",
        d.attempts,
        d.status::text AS status
    `.then((rows) => rows.map((row) => ({ ...row, attempts: Number(row.attempts) })))
  })
}
