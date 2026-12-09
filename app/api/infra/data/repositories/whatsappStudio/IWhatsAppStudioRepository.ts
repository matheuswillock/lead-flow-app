import type {
  WhatsAppStudioConnectionStatus,
  WhatsAppStudioMessageDirection,
  WhatsAppStudioMessageStatus,
  WhatsAppStudioMessageType,
} from "@prisma/client"

export interface WhatsAppAddonProductCatalogItem {
  id: string
  name: string
  priceMonthly: number
}

export interface TeamWhatsAppConnectionRecord {
  id: string
  teamId: string
  sessionId: string
  webhookToken: string
  status: WhatsAppStudioConnectionStatus
  isEnabled: boolean
  phoneNumber: string | null
  displayName: string | null
  qrCode: string | null
  qrCodeImage: string | null
  connectedAt: Date | null
  disconnectedReason: string | null
  createdByProfileId: string
  createdAt: Date
  updatedAt: Date
}

export interface LeadMatchForPhone {
  id: string
  assignedTo: string | null
  closerId: string | null
}

export interface UpsertWebhookConversationInput {
  teamId: string
  connectionId: string
  contactPhone: string
  contactJid: string | null
  contactName: string | null
  leadId: string | null
  sdrProfileId: string | null
  closerProfileId: string | null
  lastMessagePreview: string
  lastMessageAt: Date
  incrementUnread: boolean
}

export interface UpsertWebhookConversationResult {
  id: string
  contactAvatarUrl: string | null
}

export interface InsertIdempotentMessageInput {
  conversationId: string
  teamId: string
  externalMessageId: string | null
  direction: WhatsAppStudioMessageDirection
  type: WhatsAppStudioMessageType
  content: string | null
  mediaUrl: string | null
  mediaMimeType: string | null
  mediaFileName: string | null
  status: WhatsAppStudioMessageStatus
  sentByProfileId: string | null
  timestamp: Date
}

export interface BackofficeDapiConfigRecord {
  apiKey: string | null
  baseUrl: string
  updatedAt: Date | null
}

export interface IWhatsAppStudioRepository {
  getBackofficeDapiConfig(): Promise<BackofficeDapiConfigRecord | null>
  upsertBackofficeDapiConfig(input: {
    apiKey?: string | null
    baseUrl: string
    updatedByProfileId: string
  }): Promise<BackofficeDapiConfigRecord>
  findActiveWhatsAppAddonProduct(): Promise<WhatsAppAddonProductCatalogItem | null>
  findConnectionByTeamId(teamId: string): Promise<TeamWhatsAppConnectionRecord | null>
  findConnectionByWebhookToken(webhookToken: string): Promise<TeamWhatsAppConnectionRecord | null>
  upsertConnection(input: {
    teamId: string
    sessionId: string
    webhookToken: string
    status: WhatsAppStudioConnectionStatus
    isEnabled?: boolean
    qrCode?: string | null
    qrCodeImage?: string | null
    createdByProfileId: string
  }): Promise<TeamWhatsAppConnectionRecord>
  updateConnectionBySessionId(
    sessionId: string,
    data: {
      status?: WhatsAppStudioConnectionStatus
      isEnabled?: boolean
      phoneNumber?: string | null
      displayName?: string | null
      qrCode?: string | null
      qrCodeImage?: string | null
      connectedAt?: Date | null
      disconnectedReason?: string | null
    },
  ): Promise<TeamWhatsAppConnectionRecord | null>
  findUniqueLeadMatchByPhone(teamId: string, phoneDigits: string): Promise<LeadMatchForPhone | null>
  upsertConversationFromWebhook(
    input: UpsertWebhookConversationInput,
  ): Promise<UpsertWebhookConversationResult>
  insertMessageIdempotent(input: InsertIdempotentMessageInput): Promise<{ created: boolean; id: string }>
  updateMessageStatusByExternalId(
    teamId: string,
    externalMessageId: string,
    status: WhatsAppStudioMessageStatus,
  ): Promise<void>
  updateConversationAvatar(conversationId: string, avatarUrl: string): Promise<void>
}
