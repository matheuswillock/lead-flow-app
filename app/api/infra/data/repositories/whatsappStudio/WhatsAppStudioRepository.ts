import { ANONYMIZED_CONTACT_PREFIX } from "@/lib/whatsapp-studio/anonymized-conversation"
import { Prisma, type LeadStatus, type WhatsAppStudioMessageStatus } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import { phoneContactFields } from "@/lib/phone-contact"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { getStatusesAllowedToAdvanceTo } from "@/lib/whatsapp-studio/message-status"
import { normalizeAssignmentFilter } from "@/lib/whatsapp-studio/conversation-filters"
import { setLeadAuditContext } from "@/lib/leads/lead-audit-context"
import type {
  BackofficeDapiConfigRecord,
  ConversationMessageRecord,
  ConversationSummaryRecord,
  InsertIdempotentMessageInput,
  WhatsAppStudioMessageActionRecord,
  WhatsAppStudioMessageWebhookScope,
  IWhatsAppStudioRepository,
  LeadMatchForPhone,
  TeamLeadForWhatsApp,
  TeamMasterWhatsAppNotificationTarget,
  TeamWhatsAppConnectionRecord,
  UpsertWebhookConversationInput,
  UpsertWebhookConversationResult,
  WhatsAppAddonProductCatalogItem,
  LeadOwnersPatch,
} from "./IWhatsAppStudioRepository"

async function updateLeadOwners(tx: Prisma.TransactionClient, patch: LeadOwnersPatch) {
  await setLeadAuditContext(tx, patch.audit)
  await tx.lead.update({
    where: { id: patch.leadId },
    data: {
      ...(patch.assignedTo !== undefined ? { assignedTo: patch.assignedTo } : {}),
      ...(patch.closerId !== undefined ? { closerId: patch.closerId } : {}),
    },
  })
}

// Invariante do N:N: conversa criada com lead principal já nasce com a linha de vínculo.
function leadLinkCreate(teamId: string, leadId: string | null) {
  return leadId ? { leadLinks: { create: { leadId, teamId } } } : {}
}

/** Conversa anonimizada pela exclusão definitiva do lead: sem contato nem conteúdo, não é exibida. */
const NOT_ANONYMIZED = {
  NOT: { contactPhone: { startsWith: ANONYMIZED_CONTACT_PREFIX } },
} satisfies Prisma.WhatsAppStudioConversationWhereInput

const conversationSelect = {
  id: true,
  teamId: true,
  connectionId: true,
  leadId: true,
  sdrProfileId: true,
  closerProfileId: true,
  responsibleProfileId: true,
  contactPhone: true,
  contactJid: true,
  contactName: true,
  contactAvatarUrl: true,
  lastMessagePreview: true,
  lastMessageAt: true,
  unreadCount: true,
  createdAt: true,
  updatedAt: true,
  lead: {
    select: {
      id: true,
      name: true,
      status: true,
      phone: true,
      deletedAt: true,
      tagAssignments: { select: { tag: { select: { id: true, name: true, color: true } } } },
    },
  },
  leadLinks: {
    orderBy: { createdAt: "asc" },
    where: { lead: { deletedAt: null } },
    select: { lead: { select: { id: true, name: true, status: true, phone: true } } },
  },
  responsible: {
    select: {
      id: true,
      fullName: true,
      profileIconUrl: true,
    },
  },
  sdr: {
    select: {
      id: true,
      fullName: true,
      profileIconUrl: true,
    },
  },
  closer: {
    select: {
      id: true,
      fullName: true,
      profileIconUrl: true,
    },
  },
} as const

/**
 * Lead principal na lixeira some da conversa (`lead` e `leadId` nulos), sem apagar a conversa nem o
 * vínculo: a extensão de lixeira não filtra a relação aninhada em `select`. O vínculo volta ao restaurar.
 * `leadId` também some porque atribuir a conversa grava os donos no lead principal.
 */
function withVisiblePrimaryLead<T extends { leadId: string | null; lead: { deletedAt: Date | null } | null }>(
  conversation: T,
): T {
  if (!conversation.lead?.deletedAt) return conversation
  return { ...conversation, leadId: null, lead: null } as T
}

const messageSelect = {
  id: true,
  conversationId: true,
  teamId: true,
  externalMessageId: true,
  direction: true,
  type: true,
  content: true,
  mediaUrl: true,
  mediaMimeType: true,
  mediaFileName: true,
  transcription: true,
  transcriptionStatus: true,
  transcriptionError: true,
  transcribedAt: true,
  transcriptionAttempts: true,
  status: true,
  sentByProfileId: true,
  timestamp: true,
  createdAt: true,
  editedAt: true,
  deletedAt: true,
  deliveredAt: true,
  readAt: true,
  sentBy: { select: { id: true, fullName: true, profileIconUrl: true } },
  quotedMessage: {
    select: {
      id: true,
      content: true,
      direction: true,
      sentBy: { select: { fullName: true } },
    },
  },
} as const

type AssignmentField = "responsibleProfileId" | "sdrProfileId" | "closerProfileId"

/** Atribuição: ids reais em IN, `none` como campo nulo; os dois combinam por OR. */
function assignmentWhere(
  field: AssignmentField,
  values: string[] | undefined,
): Prisma.WhatsAppStudioConversationWhereInput | null {
  const filter = normalizeAssignmentFilter(values)
  if (!filter) return null

  const branches: Prisma.WhatsAppStudioConversationWhereInput[] = []
  if (filter.profileIds.length > 0) {
    branches.push({ [field]: { in: filter.profileIds } })
  }
  if (filter.includeUnassigned) {
    branches.push({ [field]: null })
  }
  return branches.length === 1 ? branches[0] : { OR: branches }
}

const connectionSelect = {
  id: true,
  teamId: true,
  sessionId: true,
  webhookToken: true,
  status: true,
  isEnabled: true,
  phoneNumber: true,
  phoneNumberCountry: true,
  phoneNumberE164: true,
  displayName: true,
  qrCode: true,
  qrCodeImage: true,
  connectedAt: true,
  disconnectedReason: true,
  createdByProfileId: true,
  createdAt: true,
  updatedAt: true,
} as const

const BACKOFFICE_DAPI_CONFIG_SELECT = {
  apiKey: true,
  baseUrl: true,
  webhookSecret: true,
  webhookSecretPrevious: true,
  audioRecordingEnabled: true,
  audioRecordingTeamIds: true,
  audioTranscriptionEnabled: true,
  audioTranscriptionTeamIds: true,
  audioTranscriptionUserIds: true,
  whisperBaseUrl: true,
  whisperApiKey: true,
  whisperModel: true,
  whisperEffort: true,
  whisperTimeoutMs: true,
  updatedAt: true,
} as const

export class WhatsAppStudioRepository implements IWhatsAppStudioRepository {
  async getBackofficeDapiConfig(): Promise<BackofficeDapiConfigRecord | null> {
    const row = await prisma.backofficeWhatsAppStudioConfig.findUnique({
      where: { key: "default" },
      select: BACKOFFICE_DAPI_CONFIG_SELECT,
    })
    return row ?? null
  }

  async findTeamsByIds(ids: string[]): Promise<Array<{ id: string; name: string }>> {
    if (ids.length === 0) return []
    return prisma.team.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true, name: true },
    })
  }

  async findProfilesByIds(
    ids: string[],
  ): Promise<Array<{ id: string; fullName: string | null; email: string }>> {
    if (ids.length === 0) return []
    return prisma.profile.findMany({
      where: { id: { in: ids } },
      select: { id: true, fullName: true, email: true },
    })
  }

  async searchProfilesByQuery(
    query: string,
  ): Promise<Array<{ id: string; fullName: string | null; email: string }>> {
    const trimmed = query.trim()
    if (trimmed.length < 2) return []
    return prisma.profile.findMany({
      where: {
        OR: [
          { fullName: { contains: trimmed, mode: "insensitive" } },
          { email: { contains: trimmed, mode: "insensitive" } },
        ],
      },
      select: { id: true, fullName: true, email: true },
      orderBy: [{ fullName: "asc" }, { email: "asc" }],
      take: 15,
    })
  }

  async findTeamMasterForWhatsAppNotification(
    teamId: string,
  ): Promise<TeamMasterWhatsAppNotificationTarget | null> {
    const team = await prisma.team.findFirst({
      where: { id: teamId, deletedAt: null },
      select: {
        id: true,
        name: true,
        master: {
          select: {
            id: true,
            supabaseId: true,
            email: true,
            fullName: true,
          },
        },
      },
    })
    if (!team?.master?.email) return null
    return {
      teamId: team.id,
      teamName: team.name,
      masterProfileId: team.master.id,
      masterSupabaseId: team.master.supabaseId,
      masterEmail: team.master.email,
      masterName: team.master.fullName,
    }
  }

  async upsertBackofficeDapiConfig(input: {
    apiKey?: string | null
    webhookSecret?: string | null
    webhookSecretPrevious?: string | null
    audioRecordingEnabled?: boolean
    audioRecordingTeamIds?: string[]
    audioTranscriptionEnabled?: boolean
    audioTranscriptionTeamIds?: string[]
    audioTranscriptionUserIds?: string[]
    whisperBaseUrl?: string | null
    whisperApiKey?: string | null
    whisperModel?: string | null
    whisperEffort?: string | null
    whisperTimeoutMs?: number | null
    baseUrl: string
    updatedByProfileId: string
  }): Promise<BackofficeDapiConfigRecord> {
    const optionalFields = {
      ...(input.apiKey !== undefined ? { apiKey: input.apiKey } : {}),
      ...(input.webhookSecret !== undefined ? { webhookSecret: input.webhookSecret } : {}),
      ...(input.webhookSecretPrevious !== undefined
        ? { webhookSecretPrevious: input.webhookSecretPrevious }
        : {}),
      ...(input.audioRecordingEnabled !== undefined
        ? { audioRecordingEnabled: input.audioRecordingEnabled }
        : {}),
      ...(input.audioRecordingTeamIds !== undefined
        ? { audioRecordingTeamIds: input.audioRecordingTeamIds }
        : {}),
      ...(input.audioTranscriptionEnabled !== undefined
        ? { audioTranscriptionEnabled: input.audioTranscriptionEnabled }
        : {}),
      ...(input.audioTranscriptionTeamIds !== undefined
        ? { audioTranscriptionTeamIds: input.audioTranscriptionTeamIds }
        : {}),
      ...(input.audioTranscriptionUserIds !== undefined
        ? { audioTranscriptionUserIds: input.audioTranscriptionUserIds }
        : {}),
      ...(input.whisperBaseUrl !== undefined ? { whisperBaseUrl: input.whisperBaseUrl } : {}),
      ...(input.whisperApiKey !== undefined ? { whisperApiKey: input.whisperApiKey } : {}),
      ...(input.whisperModel !== undefined ? { whisperModel: input.whisperModel } : {}),
      ...(input.whisperEffort !== undefined ? { whisperEffort: input.whisperEffort } : {}),
      ...(input.whisperTimeoutMs !== undefined
        ? { whisperTimeoutMs: input.whisperTimeoutMs }
        : {}),
    }
    return prisma.backofficeWhatsAppStudioConfig.upsert({
      where: { key: "default" },
      create: {
        key: "default",
        baseUrl: input.baseUrl,
        updatedByProfileId: input.updatedByProfileId,
        ...optionalFields,
      },
      update: {
        baseUrl: input.baseUrl,
        updatedByProfileId: input.updatedByProfileId,
        ...optionalFields,
      },
      select: BACKOFFICE_DAPI_CONFIG_SELECT,
    })
  }

  async findMasterSubscriptionCycle(teamId: string): Promise<string | null> {
    const window = await this.findMasterSubscriptionWindow(teamId)
    return window.cycle
  }

  async findMasterSubscriptionWindow(
    teamId: string,
  ): Promise<{ cycle: string | null; nextDueDate: Date | null }> {
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      select: { masterId: true },
    })
    if (!team?.masterId) return { cycle: null, nextDueDate: null }
    const master = await prisma.profile.findUnique({
      where: { id: team.masterId },
      select: {
        subscriptionCycle: true,
        subscriptionNextDueDate: true,
        subscription: {
          select: {
            subscriptionCycle: true,
            subscriptionNextDueDate: true,
          },
        },
      },
    })
    return {
      cycle: master?.subscription?.subscriptionCycle ?? master?.subscriptionCycle ?? null,
      nextDueDate:
        master?.subscription?.subscriptionNextDueDate ?? master?.subscriptionNextDueDate ?? null,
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

  async claimDisconnectFromConnected(
    sessionId: string,
    data: {
      status: TeamWhatsAppConnectionRecord["status"]
      phoneNumber?: string | null
      displayName?: string | null
      disconnectedReason?: string | null
    },
  ): Promise<boolean> {
    const claimed = await prisma.teamWhatsAppConnection.updateMany({
      where: { sessionId, status: "connected" },
      data: {
        ...data,
        ...(data.phoneNumber !== undefined
          ? {
              phoneNumberCountry: phoneContactFields(data.phoneNumber, "BR").phoneCountry,
              phoneNumberE164: phoneContactFields(data.phoneNumber, "BR").phoneE164,
            }
          : {}),
      },
    })
    return claimed.count === 1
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
      data: {
        ...data,
        ...(data.phoneNumber !== undefined
          ? {
              phoneNumberCountry: phoneContactFields(data.phoneNumber, "BR").phoneCountry,
              phoneNumberE164: phoneContactFields(data.phoneNumber, "BR").phoneE164,
            }
          : {}),
      },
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
        ...leadLinkCreate(input.teamId, input.leadId),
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

  /** Mensagem citada da mesma conversa, pelo id externo. Fora da conversa, não resolve. */
  private async resolveQuotedMessageId(input: InsertIdempotentMessageInput): Promise<string | null> {
    if (!input.quotedExternalMessageId) return null
    const quoted = await prisma.whatsAppStudioMessage.findFirst({
      where: {
        teamId: input.teamId,
        conversationId: input.conversationId,
        externalMessageId: input.quotedExternalMessageId,
      },
      select: { id: true },
    })
    return quoted?.id ?? null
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
          quotedMessageId:
            input.quotedMessageId ?? (await this.resolveQuotedMessageId(input)),
          quotedExternalMessageId: input.quotedExternalMessageId ?? null,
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
    at: Date = new Date(),
  ): Promise<void> {
    await prisma.whatsAppStudioMessage.updateMany({
      where: {
        teamId,
        externalMessageId,
        status: { in: getStatusesAllowedToAdvanceTo(status) },
      },
      data: {
        status,
        ...(status === "delivered" ? { deliveredAt: at } : {}),
        ...(status === "read" ? { readAt: at } : {}),
      },
    })
  }

  async updateMessageContentByExternalId(
    teamId: string,
    externalMessageId: string,
    content: string,
    editedAt: Date,
    scope: WhatsAppStudioMessageWebhookScope,
  ): Promise<void> {
    await prisma.whatsAppStudioMessage.updateMany({
      where: {
        teamId,
        externalMessageId,
        direction: scope.direction,
        conversation: { contactPhone: scope.contactPhone },
      },
      data: { content, editedAt },
    })
  }

  async markMessageDeletedByExternalId(
    teamId: string,
    externalMessageId: string,
    deletedAt: Date,
    scope: WhatsAppStudioMessageWebhookScope,
  ): Promise<void> {
    await prisma.whatsAppStudioMessage.updateMany({
      where: {
        teamId,
        externalMessageId,
        direction: scope.direction,
        conversation: { contactPhone: scope.contactPhone },
        deletedAt: null,
      },
      data: { deletedAt, content: null, mediaUrl: null },
    })
  }

  async findMessageForAction(
    teamId: string,
    messageId: string,
  ): Promise<WhatsAppStudioMessageActionRecord | null> {
    return prisma.whatsAppStudioMessage.findFirst({
      where: { id: messageId, teamId },
      select: {
        id: true,
        conversationId: true,
        direction: true,
        type: true,
        content: true,
        sentByProfileId: true,
        deletedAt: true,
        timestamp: true,
        externalMessageId: true,
        conversation: {
          select: {
            contactPhone: true,
            contactJid: true,
            connection: { select: { sessionId: true } },
          },
        },
      },
    }) as Promise<WhatsAppStudioMessageActionRecord | null>
  }

  async updateMessageContent(
    teamId: string,
    messageId: string,
    content: string,
    editedAt: Date,
  ): Promise<void> {
    await prisma.whatsAppStudioMessage.updateMany({
      where: { id: messageId, teamId },
      data: { content, editedAt },
    })
  }

  async markMessageDeleted(
    teamId: string,
    messageId: string,
    deletedByProfileId: string,
    deletedAt: Date,
  ): Promise<void> {
    await prisma.whatsAppStudioMessage.updateMany({
      where: { id: messageId, teamId, deletedAt: null },
      data: { deletedAt, deletedByProfileId, content: null, mediaUrl: null },
    })
  }

  async updateMessageMediaUrl(teamId: string, messageId: string, mediaUrl: string): Promise<void> {
    await prisma.whatsAppStudioMessage.updateMany({
      where: { id: messageId, teamId },
      data: { mediaUrl },
    })
  }

  async findProfileNameById(profileId: string): Promise<string | null> {
    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: { fullName: true },
    })
    return profile?.fullName ?? null
  }

  async findMessageForTranscription(teamId: string, messageId: string) {
    return prisma.whatsAppStudioMessage.findFirst({
      where: { id: messageId, teamId },
      select: {
        id: true,
        conversationId: true,
        teamId: true,
        type: true,
        mediaUrl: true,
        mediaMimeType: true,
        mediaFileName: true,
        deletedAt: true,
        transcription: true,
        transcriptionStatus: true,
        transcriptionError: true,
        transcribedAt: true,
        transcriptionAttempts: true,
      },
    })
  }

  async claimMessageTranscriptionPending(
    teamId: string,
    messageId: string,
    options?: { regenerate?: boolean; maxAttempts?: number },
  ): Promise<boolean> {
    const maxAttempts = options?.maxAttempts ?? 3
    const regenerate = options?.regenerate === true

    if (regenerate) {
      // Mensagens legadas já transcritas antes do contador contam 1 tentativa prévia.
      const legacyUpdated = await prisma.whatsAppStudioMessage.updateMany({
        where: {
          id: messageId,
          teamId,
          deletedAt: null,
          transcriptionStatus: "completed",
          transcriptionAttempts: 0,
        },
        data: {
          transcriptionStatus: "pending",
          transcriptionError: null,
          transcriptionAttempts: 2,
        },
      })
      if (legacyUpdated.count > 0) return true
    }

    const allowedStatuses = regenerate
      ? [{ transcriptionStatus: null }, { transcriptionStatus: "failed" as const }, { transcriptionStatus: "completed" as const }]
      : [{ transcriptionStatus: null }, { transcriptionStatus: "failed" as const }]

    const updated = await prisma.whatsAppStudioMessage.updateMany({
      where: {
        id: messageId,
        teamId,
        deletedAt: null,
        transcriptionAttempts: { lt: maxAttempts },
        OR: allowedStatuses,
      },
      data: {
        transcriptionStatus: "pending",
        transcriptionError: null,
        transcriptionAttempts: { increment: 1 },
      },
    })
    return updated.count > 0
  }

  async markMessageTranscriptionProcessing(teamId: string, messageId: string): Promise<boolean> {
    const updated = await prisma.whatsAppStudioMessage.updateMany({
      where: {
        id: messageId,
        teamId,
        deletedAt: null,
        transcriptionStatus: "pending",
      },
      data: {
        transcriptionStatus: "processing",
        transcriptionError: null,
      },
    })
    return updated.count > 0
  }

  async saveMessageTranscriptionResult(
    teamId: string,
    messageId: string,
    data: {
      status: "pending" | "completed" | "failed"
      transcription?: string | null
      error?: string | null
      transcribedAt?: Date | null
    },
  ): Promise<void> {
    await prisma.whatsAppStudioMessage.updateMany({
      where: { id: messageId, teamId },
      data: {
        transcriptionStatus: data.status,
        ...(data.transcription !== undefined ? { transcription: data.transcription } : {}),
        ...(data.error !== undefined ? { transcriptionError: data.error } : {}),
        ...(data.transcribedAt !== undefined ? { transcribedAt: data.transcribedAt } : {}),
      },
    })
  }

  async updateConversationAvatar(conversationId: string, avatarUrl: string): Promise<void> {
    await prisma.whatsAppStudioConversation.update({
      where: { id: conversationId },
      data: { contactAvatarUrl: avatarUrl },
    })
  }

  async listConversations(input: {
    teamId: string
    restrictToProfileId: string | null
    search?: string
    leadId?: string
    tagIds?: string[]
    leadStatuses?: string[]
    responsibleIds?: string[]
    sdrIds?: string[]
    closerIds?: string[]
    cursor?: string
    limit: number
  }): Promise<{ items: ConversationSummaryRecord[]; nextCursor: string | null }> {
    const andFilters: Prisma.WhatsAppStudioConversationWhereInput[] = []

    if (input.restrictToProfileId) {
      andFilters.push({
        OR: [
          { sdrProfileId: input.restrictToProfileId },
          { closerProfileId: input.restrictToProfileId },
          { responsibleProfileId: input.restrictToProfileId },
          { AND: [{ sdrProfileId: null }, { closerProfileId: null }] },
        ],
      })
    }

    const trimmedSearch = input.search?.trim()
    if (trimmedSearch) {
      const searchDigits = trimmedSearch.replace(/\D/g, "")
      const searchOr: Prisma.WhatsAppStudioConversationWhereInput[] = [
        { contactName: { contains: trimmedSearch, mode: "insensitive" } },
        { contactPhone: { contains: trimmedSearch } },
        { lead: { name: { contains: trimmedSearch, mode: "insensitive" } } },
      ]
      if (searchDigits.length >= 3) {
        searchOr.push({ contactPhone: { contains: searchDigits } })
      }
      andFilters.push({ OR: searchOr })
    }

    if (input.tagIds && input.tagIds.length > 0) {
      andFilters.push({ lead: { tagAssignments: { some: { tagId: { in: input.tagIds } } } } })
    }
    if (input.leadStatuses && input.leadStatuses.length > 0) {
      andFilters.push({ lead: { status: { in: input.leadStatuses as LeadStatus[] } } })
    }
    const assignmentFilters = [
      assignmentWhere("responsibleProfileId", input.responsibleIds),
      assignmentWhere("sdrProfileId", input.sdrIds),
      assignmentWhere("closerProfileId", input.closerIds),
    ]
    for (const filter of assignmentFilters) {
      if (filter) andFilters.push(filter)
    }

    const where: Prisma.WhatsAppStudioConversationWhereInput = {
      teamId: input.teamId,
      ...NOT_ANONYMIZED,
      ...(input.leadId ? { leadLinks: { some: { leadId: input.leadId } } } : {}),
      ...(andFilters.length > 0 ? { AND: andFilters } : {}),
    }

    const rows = await prisma.whatsAppStudioConversation.findMany({
      where,
      select: conversationSelect,
      orderBy: [{ lastMessageAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: input.limit + 1,
      ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
    })

    const hasMore = rows.length > input.limit
    const items = (hasMore ? rows.slice(0, input.limit) : rows).map(withVisiblePrimaryLead)
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null
    return { items, nextCursor }
  }

  async findConversationById(
    teamId: string,
    conversationId: string,
  ): Promise<ConversationSummaryRecord | null> {
    const row = await prisma.whatsAppStudioConversation.findFirst({
      where: { id: conversationId, teamId, ...NOT_ANONYMIZED },
      select: conversationSelect,
    })
    return row ? withVisiblePrimaryLead(row) : null
  }

  async findConversationByPhone(
    teamId: string,
    contactPhone: string,
  ): Promise<ConversationSummaryRecord | null> {
    const row = await prisma.whatsAppStudioConversation.findUnique({
      where: {
        teamId_contactPhone: { teamId, contactPhone },
      },
      select: conversationSelect,
    })
    return row ? withVisiblePrimaryLead(row) : null
  }

  async findConversationByLeadId(
    teamId: string,
    leadId: string,
  ): Promise<ConversationSummaryRecord | null> {
    const row = await prisma.whatsAppStudioConversation.findFirst({
      where: { teamId, leadLinks: { some: { leadId, lead: { deletedAt: null } } } },
      orderBy: [{ lastMessageAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      select: conversationSelect,
    })
    return row ? withVisiblePrimaryLead(row) : null
  }

  async createConversation(input: {
    teamId: string
    connectionId: string
    leadId: string | null
    sdrProfileId: string | null
    closerProfileId: string | null
    contactPhone: string
    contactName: string | null
    contactAvatarUrl: string | null
  }): Promise<ConversationSummaryRecord> {
    const row = await prisma.whatsAppStudioConversation.create({
      data: {
        teamId: input.teamId,
        connectionId: input.connectionId,
        leadId: input.leadId,
        ...leadLinkCreate(input.teamId, input.leadId),
        sdrProfileId: input.sdrProfileId,
        closerProfileId: input.closerProfileId,
        contactPhone: input.contactPhone,
        contactName: input.contactName,
        contactAvatarUrl: input.contactAvatarUrl,
      },
      select: conversationSelect,
    })
    return withVisiblePrimaryLead(row)
  }

  async findTeamLeadById(teamId: string, leadId: string): Promise<TeamLeadForWhatsApp | null> {
    return prisma.lead.findFirst({
      where: { id: leadId, teamId },
      select: {
        id: true,
        teamId: true,
        name: true,
        phone: true,
        status: true,
        assignedTo: true,
        closerId: true,
      },
    })
  }

  async listMessages(input: {
    teamId: string
    conversationId: string
    cursor?: string
    limit: number
  }): Promise<{ items: ConversationMessageRecord[]; nextCursor: string | null }> {
    const rows = await prisma.whatsAppStudioMessage.findMany({
      where: {
        teamId: input.teamId,
        conversationId: input.conversationId,
      },
      select: messageSelect,
      orderBy: [{ timestamp: "desc" }, { createdAt: "desc" }],
      take: input.limit + 1,
      ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
    })

    const hasMore = rows.length > input.limit
    const page = hasMore ? rows.slice(0, input.limit) : rows
    const nextCursor = hasMore ? (page[page.length - 1]?.id ?? null) : null
    return { items: [...page].reverse(), nextCursor }
  }

  async updateConversationAfterOutboundMessage(input: {
    conversationId: string
    lastMessagePreview: string
    lastMessageAt: Date
  }): Promise<void> {
    await prisma.whatsAppStudioConversation.update({
      where: { id: input.conversationId },
      data: {
        lastMessagePreview: input.lastMessagePreview,
        lastMessageAt: input.lastMessageAt,
      },
    })
  }

  async updateConversationLeadLink(input: {
    conversationId: string
    teamId: string
    leadId: string | null
    sdrProfileId?: string | null
    closerProfileId?: string | null
    contactAvatarUrl?: string | null
    leadOwners?: LeadOwnersPatch
  }): Promise<ConversationSummaryRecord> {
    return prisma.$transaction(async (tx) => {
      // Vínculo N:N antes dos donos: o trigger do lead alcança as conversas pela tabela de vínculo.
      if (input.leadId === null) {
        await tx.whatsAppStudioConversationLead.deleteMany({
          where: { conversationId: input.conversationId },
        })
      } else {
        await tx.whatsAppStudioConversationLead.upsert({
          where: {
            conversationId_leadId: { conversationId: input.conversationId, leadId: input.leadId },
          },
          create: {
            conversationId: input.conversationId,
            leadId: input.leadId,
            teamId: input.teamId,
          },
          update: {},
        })
      }

      // Conversa primeiro: o trigger do lead só reaplica donos às conversas já com o vínculo novo.
      const conversation = await tx.whatsAppStudioConversation.update({
        where: { id: input.conversationId },
        data: {
          leadId: input.leadId,
          ...(input.sdrProfileId !== undefined ? { sdrProfileId: input.sdrProfileId } : {}),
          ...(input.closerProfileId !== undefined ? { closerProfileId: input.closerProfileId } : {}),
          ...(input.contactAvatarUrl !== undefined
            ? { contactAvatarUrl: input.contactAvatarUrl }
            : {}),
        },
        select: conversationSelect,
      })
      if (input.leadOwners) await updateLeadOwners(tx, input.leadOwners)
      return withVisiblePrimaryLead(conversation)
    })
  }

  async addConversationLeadLink(input: {
    conversationId: string
    teamId: string
    leadId: string
  }): Promise<ConversationSummaryRecord> {
    await prisma.whatsAppStudioConversationLead.upsert({
      where: {
        conversationId_leadId: { conversationId: input.conversationId, leadId: input.leadId },
      },
      create: { conversationId: input.conversationId, leadId: input.leadId, teamId: input.teamId },
      update: {},
    })
    const row = await prisma.whatsAppStudioConversation.findUniqueOrThrow({
      where: { id: input.conversationId },
      select: conversationSelect,
    })
    return withVisiblePrimaryLead(row)
  }

  async unlinkConversationLead(input: {
    conversationId: string
    leadId: string
  }): Promise<ConversationSummaryRecord> {
    return prisma.$transaction(async (tx) => {
      await tx.whatsAppStudioConversationLead.deleteMany({
        where: { conversationId: input.conversationId, leadId: input.leadId },
      })

      const current = await tx.whatsAppStudioConversation.findUniqueOrThrow({
        where: { id: input.conversationId },
        select: { leadId: true },
      })
      // Lead principal saiu: o vínculo mais recente que restar vira o principal (ou nenhum).
      // Os donos da conversa seguem o novo principal, se ele tiver dono (mesma regra do atrelar).
      const promotedPrimary =
        current.leadId === input.leadId
          ? await tx.whatsAppStudioConversationLead.findFirst({
              where: { conversationId: input.conversationId, lead: { deletedAt: null } },
              orderBy: { createdAt: "desc" },
              select: { lead: { select: { id: true, assignedTo: true, closerId: true } } },
            })
          : null
      const promotedLead = promotedPrimary?.lead ?? null
      const promotedHasOwner = Boolean(promotedLead?.assignedTo || promotedLead?.closerId)

      const updated = await tx.whatsAppStudioConversation.update({
        where: { id: input.conversationId },
        data: {
          leadId: current.leadId === input.leadId ? (promotedLead?.id ?? null) : current.leadId,
          ...(current.leadId === input.leadId && promotedHasOwner
            ? {
                sdrProfileId: promotedLead?.assignedTo ?? null,
                closerProfileId: promotedLead?.closerId ?? null,
              }
            : {}),
        },
        select: conversationSelect,
      })
      return withVisiblePrimaryLead(updated)
    })
  }

  async updateConversationAssignment(input: {
    conversationId: string
    sdrProfileId?: string | null
    closerProfileId?: string | null
    responsibleProfileId?: string | null
    leadOwners?: LeadOwnersPatch
  }): Promise<ConversationSummaryRecord> {
    return prisma.$transaction(async (tx) => {
      const conversation = await tx.whatsAppStudioConversation.update({
        where: { id: input.conversationId },
        data: {
          ...(input.sdrProfileId !== undefined ? { sdrProfileId: input.sdrProfileId } : {}),
          ...(input.closerProfileId !== undefined ? { closerProfileId: input.closerProfileId } : {}),
          ...(input.responsibleProfileId !== undefined
            ? { responsibleProfileId: input.responsibleProfileId }
            : {}),
        },
        select: conversationSelect,
      })
      if (input.leadOwners) await updateLeadOwners(tx, input.leadOwners)
      return withVisiblePrimaryLead(conversation)
    })
  }

  async findTeamMemberFunctions(teamId: string, profileId: string): Promise<string[] | null> {
    const member = await prisma.teamMember.findFirst({
      where: { teamId, profileId },
      select: { functions: true },
    })
    return member ? member.functions.map(String) : null
  }

  async markConversationRead(conversationId: string): Promise<void> {
    await prisma.whatsAppStudioConversation.update({
      where: { id: conversationId },
      data: { unreadCount: 0 },
    })
  }
}

export const whatsAppStudioRepository = new WhatsAppStudioRepository()
