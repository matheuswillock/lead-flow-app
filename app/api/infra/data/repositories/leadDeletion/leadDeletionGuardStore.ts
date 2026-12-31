import type { Prisma } from "@prisma/client"
import {
  LEAD_DELETION_WINDOW_MS,
  type LeadDeletionGuardState,
} from "@/lib/leads/lead-deletion-policy"
import type { LeadDeletionSnapshotRow } from "@/lib/leads/lead-deletion-report"

export type Tx = Prisma.TransactionClient

/** Timeout para 10 exclusões simultâneas esperando a mesma trava de time. */
export const LEAD_DELETION_TX_OPTIONS = { maxWait: 20_000, timeout: 30_000 } as const

export type LeadDeletionKind = "soft" | "purge"

/** Item de `recentDeletions`: a exclusão e o snapshot que o relatório de alerta usa. */
export type StoredDeletion = {
  /** ISO. */
  at: string
  leadId: string
  actorProfileId: string | null
  kind: LeadDeletionKind
  snapshot: LeadDeletionSnapshotRow
}

export type GuardWindow = {
  state: LeadDeletionGuardState
  items: StoredDeletion[]
}

type GuardRow = {
  pausedUntil: Date | null
  consecutiveSeries: number
  recentDeletions: unknown
}

/** Cria a linha de guarda do time se faltar e a trava com FOR UPDATE até o fim da transação. */
export async function lockDeletionGuard(tx: Tx, teamId: string, now: Date): Promise<GuardWindow> {
  await tx.$executeRaw`
    INSERT INTO corretor_studio_lead_deletion_guards ("teamId", "consecutiveSeries", "recentDeletions", "updatedAt")
    VALUES (${teamId}::uuid, 0, '[]'::jsonb, ${now})
    ON CONFLICT ("teamId") DO NOTHING`

  const rows = await tx.$queryRaw<GuardRow[]>`
    SELECT "pausedUntil", "consecutiveSeries", "recentDeletions"
      FROM corretor_studio_lead_deletion_guards
     WHERE "teamId" = ${teamId}::uuid
       FOR UPDATE`

  const row = rows[0]
  const items = parseStoredDeletions(row?.recentDeletions)
  return {
    state: {
      recentDeletionTimes: items.map((item) => new Date(item.at)),
      pausedUntil: row?.pausedUntil ?? null,
      consecutiveSeries: row?.consecutiveSeries ?? 0,
    },
    items,
  }
}

/** Grava o estado da trava e a lista de exclusões que ainda contam para a janela. */
export async function persistDeletionGuard(
  tx: Tx,
  teamId: string,
  next: LeadDeletionGuardState,
  items: StoredDeletion[],
  now: Date,
): Promise<void> {
  await tx.$executeRaw`
    UPDATE corretor_studio_lead_deletion_guards
       SET "pausedUntil" = ${next.pausedUntil},
           "consecutiveSeries" = ${next.consecutiveSeries},
           "recentDeletions" = ${JSON.stringify(items)}::jsonb,
           "updatedAt" = ${now}
     WHERE "teamId" = ${teamId}::uuid`
}

/** Exclusões dentro da janela de 5 minutos: só elas contam para a série e para o alerta. */
export function storedDeletionsWithin(items: StoredDeletion[], now: Date): StoredDeletion[] {
  return items.filter((item) => now.getTime() - Date.parse(item.at) <= LEAD_DELETION_WINDOW_MS)
}

export function toStoredDeletion(input: {
  at: Date
  leadId: string
  actorProfileId: string | null
  kind: LeadDeletionKind
  snapshot: LeadDeletionSnapshotRow
}): StoredDeletion {
  return {
    at: input.at.toISOString(),
    leadId: input.leadId,
    actorProfileId: input.actorProfileId,
    kind: input.kind,
    snapshot: input.snapshot,
  }
}

/** Os itens foram gravados por este repositório; a forma é conferida ao ler. */
function parseStoredDeletions(value: unknown): StoredDeletion[] {
  if (!Array.isArray(value)) return []
  return value as StoredDeletion[]
}
