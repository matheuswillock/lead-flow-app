import { Prisma } from "@prisma/client"
import {
  LEAD_DELETION_BURST_LIMIT,
  LEAD_DELETION_PAUSE_MS,
  LEAD_DELETION_WINDOW_MS,
  type LeadDeletionDecision,
} from "@/lib/leads/lead-deletion-policy"
import type { LeadDeletionSnapshotRow } from "@/lib/leads/lead-deletion-report"
import type { LeadDeletionSeriesSummary } from "./ILeadDeletionRepository"
import {
  persistDeletionGuard,
  storedDeletionsWithin,
  type GuardWindow,
  type StoredDeletion,
  type Tx,
} from "./leadDeletionGuardStore"
import { loadTeamDeletionRecipients } from "./leadDeletionRecipients"

type AllowedDecision = Extract<LeadDeletionDecision, { status: "allowed" }>

export type DeletionRecording = {
  teamId: string
  actorProfileId: string | null
  now: Date
  window: GuardWindow
  decision: AllowedDecision
  item: StoredDeletion
}

type PriorSeries = {
  rows: LeadDeletionSnapshotRow[]
  leadIds: string[]
  actorProfileIds: string[]
}

/**
 * Registra a exclusão na trava. Se ela abre uma série, cria a rajada (com a notificação e, na 3ª
 * série, as entregas do alerta) na mesma transação. Chamar depois de a exclusão ter sido aplicada.
 */
export async function recordDeletion(tx: Tx, recording: DeletionRecording): Promise<LeadDeletionSeriesSummary | null> {
  const { decision, now, teamId } = recording
  const withinWindow = storedDeletionsWithin(recording.window.items, now)

  if (!decision.opensSeries) {
    await persistDeletionGuard(tx, teamId, decision.next, [...withinWindow, recording.item], now)
    return null
  }

  const series = await openDeletionSeries(tx, {
    ...recording,
    seriesItems: [...withinWindow, recording.item],
    seriesNumber: decision.seriesNumber,
    sendAlertEmail: decision.sendAlertEmail,
    pausedUntil: decision.next.pausedUntil ?? new Date(now.getTime() + LEAD_DELETION_PAUSE_MS),
  })
  await persistDeletionGuard(tx, teamId, decision.next, [], now)
  return series
}

type OpenInput = DeletionRecording & {
  seriesItems: StoredDeletion[]
  seriesNumber: number
  sendAlertEmail: boolean
  pausedUntil: Date
}

async function openDeletionSeries(tx: Tx, input: OpenInput): Promise<LeadDeletionSeriesSummary> {
  // Série 1 reinicia a contagem: snapshots de séries anteriores que não geraram alerta saem agora.
  if (input.seriesNumber === 1) await clearUnalertedSnapshots(tx, input.teamId)

  // A 3ª série carrega as 2 anteriores do ciclo: o alerta cobre as 3 e elas perdem o snapshot próprio.
  const prior = input.sendAlertEmail ? await takePriorSeries(tx, input.teamId, input.seriesNumber - 1) : []

  const rows = latestRowPerLead([
    ...prior.flatMap((series) => series.rows),
    ...input.seriesItems.map((item) => item.snapshot),
  ])
  const leadIds = unique([...prior.flatMap((series) => series.leadIds), ...input.seriesItems.map((item) => item.leadId)])
  const actorProfileIds = unique([
    ...prior.flatMap((series) => series.actorProfileIds),
    ...input.seriesItems.map((item) => item.actorProfileId),
  ].filter((id): id is string => id !== null))

  const burst = await tx.leadDeletionBurst.create({
    data: {
      teamId: input.teamId,
      seriesNumber: input.seriesNumber,
      openedAt: input.now,
      pausedUntil: input.pausedUntil,
      leadIds,
      actorProfileIds,
      snapshot: rows,
      alertTriggered: input.sendAlertEmail,
    },
    select: { id: true },
  })

  const recipients = await loadTeamDeletionRecipients(tx, input.teamId)
  const message = seriesNotificationMessage(input.sendAlertEmail)
  await tx.notification.createMany({
    data: recipients.map((recipient) => ({
      recipientProfileId: recipient.profileId,
      actorProfileId: input.actorProfileId,
      teamId: input.teamId,
      type: "LEAD_DELETION_BURST",
      message,
      metadata: {
        burstId: burst.id,
        seriesNumber: input.seriesNumber,
        pausedUntil: input.pausedUntil.toISOString(),
        alertTriggered: input.sendAlertEmail,
      },
    })),
  })

  if (input.sendAlertEmail) {
    await tx.leadDeletionAlertDelivery.createMany({
      data: recipients.map((recipient) => ({
        burstId: burst.id,
        teamId: input.teamId,
        recipientProfileId: recipient.profileId,
        recipientEmail: recipient.email,
        status: "pending",
        attempts: 0,
        nextAttemptAt: input.now,
      })),
    })
  }

  return {
    burstId: burst.id,
    seriesNumber: input.seriesNumber,
    pausedUntil: input.pausedUntil,
    sendAlertEmail: input.sendAlertEmail,
  }
}

async function clearUnalertedSnapshots(tx: Tx, teamId: string): Promise<void> {
  await tx.leadDeletionBurst.updateMany({
    where: { teamId, alertTriggered: false, snapshot: { not: Prisma.DbNull } },
    data: { snapshot: Prisma.DbNull },
  })
}

/** Lê as `count` séries anteriores sem alerta, da mais antiga para a mais recente, e zera o snapshot delas. */
async function takePriorSeries(tx: Tx, teamId: string, count: number): Promise<PriorSeries[]> {
  if (count <= 0) return []

  const bursts = await tx.leadDeletionBurst.findMany({
    where: { teamId, alertTriggered: false, snapshot: { not: Prisma.DbNull } },
    orderBy: { openedAt: "desc" },
    take: count,
    select: { id: true, leadIds: true, actorProfileIds: true, snapshot: true },
  })
  if (bursts.length === 0) return []

  await tx.leadDeletionBurst.updateMany({
    where: { id: { in: bursts.map((burst) => burst.id) } },
    data: { snapshot: Prisma.DbNull },
  })

  return bursts.reverse().map((burst) => ({
    rows: Array.isArray(burst.snapshot) ? (burst.snapshot as unknown as LeadDeletionSnapshotRow[]) : [],
    leadIds: burst.leadIds,
    actorProfileIds: burst.actorProfileIds,
  }))
}

function seriesNotificationMessage(sendAlertEmail: boolean): string {
  const windowMinutes = LEAD_DELETION_WINDOW_MS / 60_000
  const pauseMinutes = LEAD_DELETION_PAUSE_MS / 60_000
  const base = `O time excluiu ${LEAD_DELETION_BURST_LIMIT} leads em ${windowMinutes} minutos. Novas exclusões ficam pausadas por ${pauseMinutes} minutos.`
  return sendAlertEmail ? `${base} O relatório será enviado por e-mail.` : base
}

/** Lixeira e purga do mesmo lead contam duas vezes na trava, mas viram uma linha: vale a mais recente. */
function latestRowPerLead(rows: LeadDeletionSnapshotRow[]): LeadDeletionSnapshotRow[] {
  return Array.from(new Map(rows.map((row) => [row.leadId, row])).values())
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values))
}
