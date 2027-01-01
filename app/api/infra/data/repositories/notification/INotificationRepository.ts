import type { NotificationType, Prisma } from "@prisma/client"
import type { NotificationListFilter } from "@/lib/notifications/notification-list-filter"

export interface CreateSystemNotificationInput {
  teamId: string
  recipientProfileId: string
  type: NotificationType
  message: string
  metadata?: Prisma.InputJsonValue
}

export interface CreateNotificationRecordInput {
  recipientProfileId: string
  actorProfileId?: string | null
  teamId: string
  type: NotificationType
  message: string
  metadata?: Prisma.InputJsonValue
}

export interface CreatedNotificationRecord {
  id: string
  type: NotificationType
  message: string
  metadata: Prisma.JsonValue | null
}

export interface NotificationActorSummary {
  id: string
  fullName: string | null
  email: string
  profileIconUrl: string | null
}

export interface NotificationListRecord {
  id: string
  recipientProfileId: string
  actorProfileId: string | null
  teamId: string
  type: NotificationType
  message: string
  metadata: Prisma.JsonValue | null
  isRead: boolean
  readAt: Date | null
  createdAt: Date
  updatedAt: Date
  actor: NotificationActorSummary | null
}

export interface InsertActivityReactionRawInput {
  recipientProfileId: string
  actorProfileId: string
  teamId: string
  message: string
  metadata: Record<string, unknown>
}

export interface ISystemNotificationWriter {
  createSystemNotification(input: CreateSystemNotificationInput): Promise<void>
}

export interface INotificationRepository extends ISystemNotificationWriter {
  createNotification(input: CreateNotificationRecordInput): Promise<CreatedNotificationRecord>
  createNotificationsMany(items: CreateNotificationRecordInput[]): Promise<number>
  insertActivityReactionNotificationRaw(input: InsertActivityReactionRawInput): Promise<{ id: string } | null>
  listByRecipient(input: {
    recipientProfileId: string
    limit: number
    offset: number
    filter?: NotificationListFilter
  }): Promise<{ notifications: NotificationListRecord[]; total: number }>
  countUnreadByRecipient(recipientProfileId: string): Promise<number>
  markAllAsReadByRecipient(recipientProfileId: string): Promise<number>
  markSelectedAsReadByRecipient(recipientProfileId: string, notificationIds: string[]): Promise<number>
  markSelectedAsUnreadByRecipient(recipientProfileId: string, notificationIds: string[]): Promise<number>
  deleteByRecipient(recipientProfileId: string, notificationIds: string[]): Promise<number>
  findProfileDisplayNames(
    profileIds: string[],
  ): Promise<Array<{ id: string; fullName: string | null; email: string }>>
}
