import { LeadDeletionAlertStatus } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type {
  ClaimedLeadDeletionAlert,
  LeadDeletionAlertDeliveryPort,
} from "@/app/api/services/leads/LeadDeletionAlertService"
import type { LeadDeletionSnapshotRow } from "@/lib/leads/lead-deletion-report"
import { claimDueDeliveries, type ClaimedDeliveryRow } from "./leadDeletionAlertClaim"
import { clearSnapshotWhenSettled, lockBurst } from "./leadDeletionAlertSettlement"

const MAX_STORED_ERROR_LENGTH = 500

type ClaimContext = {
  rowsByBurst: Map<string, { snapshot: LeadDeletionSnapshotRow[]; actorProfileIds: string[]; teamName: string }>
  namesByProfile: Map<string, string>
}

/** Adaptador Postgres da porta de entregas do alerta. `maxAttempts` vem da composição, não daqui. */
export class LeadDeletionAlertDeliveryRepository implements LeadDeletionAlertDeliveryPort {
  constructor(private readonly maxAttempts: number) {}

  async claimPending(input: { now: Date; limit: number; burstId?: string }): Promise<ClaimedLeadDeletionAlert[]> {
    const rows = await claimDueDeliveries({ ...input, maxAttempts: this.maxAttempts })

    for (const burstId of unique(rows.filter((row) => row.status === "failed").map((row) => row.burstId))) {
      await this.settleBurst(burstId)
    }

    const claimed = rows.filter((row) => row.status === "sending")
    if (claimed.length === 0) return []
    return this.hydrate(claimed)
  }

  async markSent(input: { deliveryId: string; providerMessageId: string | null; sentAt: Date }): Promise<void> {
    await this.finish(input.deliveryId, {
      status: LeadDeletionAlertStatus.sent,
      providerMessageId: input.providerMessageId,
      sentAt: input.sentAt,
      lastError: null,
    })
  }

  /** `nextAttemptAt` nulo esgota a entrega (failed); com data, ela volta para pending e é reagendada. */
  async markFailed(input: { deliveryId: string; error: string; nextAttemptAt: Date | null }): Promise<void> {
    await this.finish(input.deliveryId, {
      status: input.nextAttemptAt ? LeadDeletionAlertStatus.pending : LeadDeletionAlertStatus.failed,
      lastError: truncate(input.error),
      ...(input.nextAttemptAt ? { nextAttemptAt: input.nextAttemptAt } : {}),
    })
  }

  private async finish(
    deliveryId: string,
    data: {
      status: LeadDeletionAlertStatus
      providerMessageId?: string | null
      sentAt?: Date
      lastError: string | null
      nextAttemptAt?: Date
    },
  ): Promise<void> {
    const delivery = await prisma.leadDeletionAlertDelivery.findUnique({
      where: { id: deliveryId },
      select: { burstId: true },
    })
    if (!delivery) return

    await prisma.$transaction(async (tx) => {
      await lockBurst(tx, delivery.burstId)
      await tx.leadDeletionAlertDelivery.update({ where: { id: deliveryId }, data })
      await clearSnapshotWhenSettled(tx, delivery.burstId)
    })
  }

  private async settleBurst(burstId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await lockBurst(tx, burstId)
      await clearSnapshotWhenSettled(tx, burstId)
    })
  }

  /** Lê rajadas, nomes de time e nomes de perfis em consultas fixas, sem N+1. */
  private async hydrate(claimed: ClaimedDeliveryRow[]): Promise<ClaimedLeadDeletionAlert[]> {
    const context = await this.loadContext(unique(claimed.map((row) => row.burstId)), claimed)

    return claimed.map((row) => {
      const burst = context.rowsByBurst.get(row.burstId)
      return {
        deliveryId: row.id,
        burstId: row.burstId,
        teamId: row.teamId,
        teamName: burst?.teamName ?? "",
        recipientEmail: row.recipientEmail,
        recipientName: row.recipientProfileId ? (context.namesByProfile.get(row.recipientProfileId) ?? null) : null,
        attempts: row.attempts,
        actorNames: (burst?.actorProfileIds ?? [])
          .map((id) => context.namesByProfile.get(id))
          .filter((name): name is string => Boolean(name)),
        rows: burst?.snapshot ?? [],
      }
    })
  }

  private async loadContext(burstIds: string[], claimed: ClaimedDeliveryRow[]): Promise<ClaimContext> {
    const bursts = await prisma.leadDeletionBurst.findMany({
      where: { id: { in: burstIds } },
      select: { id: true, snapshot: true, actorProfileIds: true, team: { select: { name: true } } },
    })

    const profileIds = unique([
      ...bursts.flatMap((burst) => burst.actorProfileIds),
      ...claimed.map((row) => row.recipientProfileId).filter((id): id is string => id !== null),
    ])
    const profiles = profileIds.length
      ? await prisma.profile.findMany({ where: { id: { in: profileIds } }, select: { id: true, fullName: true } })
      : []

    return {
      rowsByBurst: new Map(
        bursts.map((burst) => [
          burst.id,
          {
            snapshot: Array.isArray(burst.snapshot) ? (burst.snapshot as unknown as LeadDeletionSnapshotRow[]) : [],
            actorProfileIds: burst.actorProfileIds,
            teamName: burst.team.name,
          },
        ]),
      ),
      namesByProfile: new Map(
        profiles.filter((profile) => profile.fullName).map((profile) => [profile.id, profile.fullName as string]),
      ),
    }
  }
}

/** Mensagem de provedor pode ser longa: guarda só o início, como o serviço já faz com e-mails mascarados. */
function truncate(value: string): string {
  return value.slice(0, MAX_STORED_ERROR_LENGTH)
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values))
}

export function createLeadDeletionAlertDeliveryRepository(options: { maxAttempts: number }): LeadDeletionAlertDeliveryRepository {
  return new LeadDeletionAlertDeliveryRepository(options.maxAttempts)
}
