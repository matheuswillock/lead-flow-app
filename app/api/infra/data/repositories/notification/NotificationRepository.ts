import type { Prisma } from "@prisma/client"
import prisma from "@/app/api/infra/data/prisma"
import {
  URGENT_NOTIFICATION_TYPES,
  type NotificationListFilter,
} from "@/lib/notifications/notification-list-filter"
import type {
  CreatedNotificationRecord,
  CreateNotificationRecordInput,
  CreateSystemNotificationInput,
  INotificationRepository,
  InsertActivityReactionRawInput,
  NotificationListRecord,
} from "./INotificationRepository"

const FILTER_WHERE: Record<NotificationListFilter, Prisma.NotificationWhereInput> = {
  all: {},
  unread: { isRead: false },
  urgent: { type: { in: [...URGENT_NOTIFICATION_TYPES] } },
}

export class NotificationRepository implements INotificationRepository {
  async createSystemNotification(input: CreateSystemNotificationInput): Promise<void> {
    await prisma.notification.create({
      data: {
        teamId: input.teamId,
        recipientProfileId: input.recipientProfileId,
        type: input.type,
        message: input.message,
        metadata: input.metadata,
      },
    })
  }

  async createNotification(input: CreateNotificationRecordInput): Promise<CreatedNotificationRecord> {
    return prisma.notification.create({
      data: {
        recipientProfileId: input.recipientProfileId,
        actorProfileId: input.actorProfileId ?? null,
        teamId: input.teamId,
        type: input.type,
        message: input.message,
        metadata: input.metadata,
      },
      select: {
        id: true,
        type: true,
        message: true,
        metadata: true,
      },
    })
  }

  async createNotificationsMany(items: CreateNotificationRecordInput[]): Promise<number> {
    if (items.length === 0) return 0

    const result = await prisma.notification.createMany({
      data: items.map((item) => ({
        recipientProfileId: item.recipientProfileId,
        actorProfileId: item.actorProfileId ?? null,
        teamId: item.teamId,
        type: item.type,
        message: item.message,
        metadata: item.metadata,
      })),
      skipDuplicates: false,
    })

    return result.count
  }

  async insertActivityReactionNotificationRaw(
    input: InsertActivityReactionRawInput,
  ): Promise<{ id: string } | null> {
    const inserted = await prisma.$queryRaw<Array<{ id: string }>>`
      INSERT INTO "corretor_studio_notifications" (
        "recipientProfileId",
        "actorProfileId",
        "teamId",
        "type",
        "message",
        "metadata"
      )
      VALUES (
        ${input.recipientProfileId}::uuid,
        ${input.actorProfileId}::uuid,
        ${input.teamId}::uuid,
        'ACTIVITY_REACTION'::"notification_type",
        ${input.message},
        ${JSON.stringify(input.metadata)}::jsonb
      )
      RETURNING "id";
    `

    return inserted[0] ?? null
  }

  async listByRecipient(input: {
    recipientProfileId: string
    limit: number
    offset: number
    filter?: NotificationListFilter
  }): Promise<{ notifications: NotificationListRecord[]; total: number }> {
    const where: Prisma.NotificationWhereInput = {
      ...FILTER_WHERE[input.filter ?? "all"],
      recipientProfileId: input.recipientProfileId,
    }

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        select: {
          id: true,
          recipientProfileId: true,
          actorProfileId: true,
          teamId: true,
          type: true,
          message: true,
          metadata: true,
          isRead: true,
          readAt: true,
          createdAt: true,
          updatedAt: true,
          actor: {
            select: {
              id: true,
              fullName: true,
              email: true,
              profileIconUrl: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: input.limit,
        skip: input.offset,
      }),
      prisma.notification.count({ where }),
    ])

    return { notifications, total }
  }

  async countUnreadByRecipient(recipientProfileId: string): Promise<number> {
    return prisma.notification.count({
      where: {
        recipientProfileId,
        isRead: false,
      },
    })
  }

  async markAllAsReadByRecipient(recipientProfileId: string): Promise<number> {
    const result = await prisma.notification.updateMany({
      where: {
        recipientProfileId,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    })

    return result.count
  }

  async markSelectedAsReadByRecipient(
    recipientProfileId: string,
    notificationIds: string[],
  ): Promise<number> {
    if (notificationIds.length === 0) return 0

    const result = await prisma.notification.updateMany({
      where: {
        recipientProfileId,
        id: { in: notificationIds },
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    })

    return result.count
  }

  async markSelectedAsUnreadByRecipient(
    recipientProfileId: string,
    notificationIds: string[],
  ): Promise<number> {
    if (notificationIds.length === 0) return 0

    const result = await prisma.notification.updateMany({
      where: {
        recipientProfileId,
        id: { in: notificationIds },
        isRead: true,
      },
      data: {
        isRead: false,
        readAt: null,
      },
    })

    return result.count
  }

  async deleteByRecipient(recipientProfileId: string, notificationIds: string[]): Promise<number> {
    if (notificationIds.length === 0) return 0

    const result = await prisma.notification.deleteMany({
      where: {
        recipientProfileId,
        id: { in: notificationIds },
      },
    })

    return result.count
  }

  async findProfileDisplayNames(
    profileIds: string[],
  ): Promise<Array<{ id: string; fullName: string | null; email: string }>> {
    if (profileIds.length === 0) return []

    return prisma.profile.findMany({
      where: { id: { in: profileIds } },
      select: { id: true, fullName: true, email: true },
    })
  }
}

export const notificationRepository = new NotificationRepository()
