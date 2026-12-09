import { Prisma, type WhatsAppStudioMessageStatus } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import type {
  BackofficeDapiConfigRecord,
  InsertIdempotentMessageInput,
  IWhatsAppStudioRepository,
  LeadMatchForPhone,
  TeamWhatsAppConnectionRecord,
  UpsertWebhookConversationInput,
  UpsertWebhookConversationResult,
  WhatsAppAddonProductCatalogItem,
} from "./IWhatsAppStudioRepository"

const connectionSelect = {
  id: true,
  teamId: true,
  sessionId: true,
  webhookToken: true,
  status: true,
  isEnabled: true,
  phoneNumber: true,
  displayName: true,
  qrCode: true,
  qrCodeImage: true,
  connectedAt: true,
  disconnectedReason: true,
  createdByProfileId: true,
  createdAt: true,
  updatedAt: true,
} as const

export class WhatsAppStudioRepository implements IWhatsAppStudioRepository {
  async getBackofficeDapiConfig(): Promise<BackofficeDapiConfigRecord | null> {
    const row = await prisma.backofficeWhatsAppStudioConfig.findUnique({
      where: { key: "default" },
      select: { apiKey: true, baseUrl: true, updatedAt: true },
    })
    if (!row) return null
    return {
      apiKey: row.apiKey,
      baseUrl: row.baseUrl,
      updatedAt: row.updatedAt,
    }
  }

  async upsertBackofficeDapiConfig(input: {
    apiKey?: string | null
    baseUrl: string
    updatedByProfileId: string
  }): Promise<BackofficeDapiConfigRecord> {
    const row = await prisma.backofficeWhatsAppStudioConfig.upsert({
      where: { key: "default" },
      create: {
        key: "default",
        apiKey: input.apiKey ?? null,
        baseUrl: input.baseUrl,
        updatedByProfileId: input.updatedByProfileId,
      },
      update: {
        baseUrl: input.baseUrl,
        updatedByProfileId: input.updatedByProfileId,
        ...(input.apiKey !== undefined ? { apiKey: input.apiKey } : {}),
      },
      select: { apiKey: true, baseUrl: true, updatedAt: true },
    })
    return {
      apiKey: row.apiKey,
      baseUrl: row.baseUrl,
      updatedAt: row.updatedAt,
    }
  }

  async findActiveWhatsAppAddonProduct(): Promise<WhatsAppAddonProductCatalogItem | null> {
    const product = await prisma.backofficeProduct.findFirst({
      where: {
        isActive: true,
        featureSlugs: { has: FEATURE_SLUGS.WHATSAPP },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, priceMonthly: true },
    })

    if (!product || product.priceMonthly === null) return null
    const priceMonthly = Number(product.priceMonthly)
    if (!Number.isFinite(priceMonthly) || priceMonthly <= 0) return null

    return { id: product.id, name: product.name, priceMonthly }
  }

  async findConnectionByTeamId(teamId: string): Promise<TeamWhatsAppConnectionRecord | null> {
    return prisma.teamWhatsAppConnection.findUnique({
      where: { teamId },
      select: connectionSelect,
    })
  }

  async findConnectionByWebhookToken(
    webhookToken: string,
  ): Promise<TeamWhatsAppConnectionRecord | null> {
    return prisma.teamWhatsAppConnection.findUnique({
      where: { webhookToken },
      select: connectionSelect,
    })
  }

  async upsertConnection(input: {
    teamId: string
    sessionId: string
    webhookToken: string
    status: TeamWhatsAppConnectionRecord["status"]
    isEnabled?: boolean
    qrCode?: string | null
    qrCodeImage?: string | null
    createdByProfileId: string
  }): Promise<TeamWhatsAppConnectionRecord> {
    return prisma.teamWhatsAppConnection.upsert({
      where: { teamId: input.teamId },
      create: {
        teamId: input.teamId,
        sessionId: input.sessionId,
        webhookToken: input.webhookToken,
        status: input.status,
        isEnabled: input.isEnabled ?? true,
        qrCode: input.qrCode ?? null,
        qrCodeImage: input.qrCodeImage ?? null,
        createdByProfileId: input.createdByProfileId,
      },
      update: {
        status: input.status,
        ...(input.isEnabled !== undefined ? { isEnabled: input.isEnabled } : {}),
        ...(input.qrCode !== undefined ? { qrCode: input.qrCode } : {}),
        ...(input.qrCodeImage !== undefined ? { qrCodeImage: input.qrCodeImage } : {}),
      },
      select: connectionSelect,
    })
  }

  async updateConnectionBySessionId(
    sessionId: string,
    data: {
      status?: TeamWhatsAppConnectionRecord["status"]
      isEnabled?: boolean
      phoneNumber?: string | null
      displayName?: string | null
      qrCode?: string | null
      qrCodeImage?: string | null
      connectedAt?: Date | null
      disconnectedReason?: string | null
    },
  ): Promise<TeamWhatsAppConnectionRecord | null> {
    const existing = await prisma.teamWhatsAppConnection.findUnique({
      where: { sessionId },
      select: { id: true },
    })
    if (!existing) return null

    return prisma.teamWhatsAppConnection.update({
      where: { sessionId },
      data,
      select: connectionSelect,
    })
  }

  async findUniqueLeadMatchByPhone(
    teamId: string,
    phoneDigits: string,
  ): Promise<LeadMatchForPhone | null> {
    if (phoneDigits.length < 8) return null
    const tail = phoneDigits.slice(-8)
    const candidates = await prisma.lead.findMany({
      where: {
        teamId,
        phone: { contains: tail },
      },
      take: 5,
      select: {
        id: true,
        phone: true,
        assignedTo: true,
        closerId: true,
      },
    })

    const exact = candidates.filter((lead) => {
      const digits = (lead.phone ?? "").replace(/\D/g, "")
      return (
        digits === phoneDigits ||
        (digits.length >= 10 && phoneDigits.endsWith(digits)) ||
        (phoneDigits.length >= 10 && digits.endsWith(phoneDigits))
      )
    })

    if (exact.length !== 1) return null
    return {
      id: exact[0].id,
      assignedTo: exact[0].assignedTo,
      closerId: exact[0].closerId,
    }
  }

  async upsertConversationFromWebhook(
    input: UpsertWebhookConversationInput,
  ): Promise<UpsertWebhookConversationResult> {
    const existing = await prisma.whatsAppStudioConversation.findUnique({
      where: {
        teamId_contactPhone: {
          teamId: input.teamId,
          contactPhone: input.contactPhone,
        },
      },
      select: { id: true, contactAvatarUrl: true },
    })

    if (existing) {
      return prisma.whatsAppStudioConversation.update({
        where: { id: existing.id },
        data: {
          ...(input.contactJid ? { contactJid: input.contactJid } : {}),
          ...(input.contactName ? { contactName: input.contactName } : {}),
          lastMessagePreview: input.lastMessagePreview,
          lastMessageAt: input.lastMessageAt,
          ...(input.incrementUnread ? { unreadCount: { increment: 1 } } : {}),
        },
        select: { id: true, contactAvatarUrl: true },
      })
    }

    return prisma.whatsAppStudioConversation.create({
      data: {
        teamId: input.teamId,
        connectionId: input.connectionId,
        leadId: input.leadId,
        sdrProfileId: input.sdrProfileId,
        closerProfileId: input.closerProfileId,
        contactPhone: input.contactPhone,
        contactJid: input.contactJid,
        contactName: input.contactName,
        lastMessagePreview: input.lastMessagePreview,
        lastMessageAt: input.lastMessageAt,
        unreadCount: input.incrementUnread ? 1 : 0,
      },
      select: { id: true, contactAvatarUrl: true },
    })
  }

  async insertMessageIdempotent(
    input: InsertIdempotentMessageInput,
  ): Promise<{ created: boolean; id: string }> {
    if (input.externalMessageId) {
      const existing = await prisma.whatsAppStudioMessage.findUnique({
        where: {
          teamId_externalMessageId: {
            teamId: input.teamId,
            externalMessageId: input.externalMessageId,
          },
        },
        select: { id: true },
      })
      if (existing) {
        return { created: false, id: existing.id }
      }
    }

    try {
      const created = await prisma.whatsAppStudioMessage.create({
        data: {
          conversationId: input.conversationId,
          teamId: input.teamId,
          externalMessageId: input.externalMessageId,
          direction: input.direction,
          type: input.type,
          content: input.content,
          mediaUrl: input.mediaUrl,
          mediaMimeType: input.mediaMimeType,
          mediaFileName: input.mediaFileName,
          status: input.status,
          sentByProfileId: input.sentByProfileId,
          timestamp: input.timestamp,
        },
        select: { id: true },
      })
      return { created: true, id: created.id }
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        input.externalMessageId
      ) {
        const raced = await prisma.whatsAppStudioMessage.findUnique({
          where: {
            teamId_externalMessageId: {
              teamId: input.teamId,
              externalMessageId: input.externalMessageId,
            },
          },
          select: { id: true },
        })
        if (raced) return { created: false, id: raced.id }
      }
      throw error
    }
  }

  async updateMessageStatusByExternalId(
    teamId: string,
    externalMessageId: string,
    status: WhatsAppStudioMessageStatus,
  ): Promise<void> {
    await prisma.whatsAppStudioMessage.updateMany({
      where: { teamId, externalMessageId },
      data: { status },
    })
  }

  async updateConversationAvatar(conversationId: string, avatarUrl: string): Promise<void> {
    await prisma.whatsAppStudioConversation.update({
      where: { id: conversationId },
      data: { contactAvatarUrl: avatarUrl },
    })
  }
}

export const whatsAppStudioRepository = new WhatsAppStudioRepository()
