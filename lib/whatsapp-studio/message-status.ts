import type { WhatsAppStudioMessageStatus } from "@prisma/client"

const STATUS_RANK: Record<WhatsAppStudioMessageStatus, number> = {
  pending: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 0,
}

/**
 * Estados que podem ser sobrescritos por `next`. Webhooks podem chegar fora de ordem
 * (um `delivered` depois de um `read`): o status só avança, nunca regride.
 */
export function getStatusesAllowedToAdvanceTo(
  next: WhatsAppStudioMessageStatus,
): WhatsAppStudioMessageStatus[] {
  return (Object.keys(STATUS_RANK) as WhatsAppStudioMessageStatus[]).filter(
    (current) => STATUS_RANK[current] < STATUS_RANK[next],
  )
}
