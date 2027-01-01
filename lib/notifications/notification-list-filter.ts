import type { NotificationType } from "@prisma/client"

export const NOTIFICATION_LIST_FILTERS = ["all", "unread", "urgent"] as const

export type NotificationListFilter = (typeof NOTIFICATION_LIST_FILTERS)[number]

/** Avisos que pedem ação: recebem o selo "Urgente" e entram no filtro "Urgentes". */
export const URGENT_NOTIFICATION_TYPES = [
  "LEAD_PROPOSAL_PENDING",
  "GOOGLE_CONNECTION_BROKEN",
  "EMAIL_CAMPAIGN_DISPATCH_FAILED",
  "WEBHOOK_AUTO_PAUSED",
  "STUDIO_DOMAIN_DNS_ACTION_REQUIRED",
] as const satisfies readonly NotificationType[]

const urgentTypes: ReadonlySet<string> = new Set(URGENT_NOTIFICATION_TYPES)

export function isUrgentNotificationType(type: string): boolean {
  return urgentTypes.has(type)
}

/** Sem valor, lista tudo; valor desconhecido devolve null para a rota responder 400. */
export function parseNotificationListFilter(value: string | null): NotificationListFilter | null {
  if (value === null) return "all"
  return NOTIFICATION_LIST_FILTERS.find((filter) => filter === value) ?? null
}
