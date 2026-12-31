import type {
  LeadStatus,
  WhatsAppStudioConnectionStatus,
  WhatsAppStudioMessageDirection,
  WhatsAppStudioMessageStatus,
  WhatsAppStudioMessageType,
  WhatsAppStudioTranscriptionStatus,
} from "@prisma/client"
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context"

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
  quotedMessageId?: string | null
  /** Id externo da mensagem citada (resposta recebida). Resolvido só na mesma conversa. */
  quotedExternalMessageId?: string | null
}

export interface BackofficeDapiConfigRecord {
  apiKey: string | null
  baseUrl: string
  webhookSecret: string | null
  webhookSecretPrevious: string | null
  audioRecordingEnabled: boolean
  audioRecordingTeamIds: string[]
  audioTranscriptionEnabled: boolean
  audioTranscriptionTeamIds: string[]
  audioTranscriptionUserIds: string[]
  whisperBaseUrl: string | null
  whisperApiKey: string | null
  whisperModel: string | null
  whisperEffort?: string | null
  whisperTimeoutMs: number | null
  updatedAt: Date | null
}

export interface ConversationLeadSummary {
  id: string
  name: string
  status: LeadStatus | null
  phone: string | null
  tagAssignments: Array<{ tag: { id: string; name: string; color: string } }>
}

/**
 * Donos do lead a gravar: `assignedTo` (SDR) e `closerId` (CLOSER).
 * Campo `undefined` não altera; `null` limpa. O Responsável da conversa nunca entra aqui.
 */
export interface LeadOwnersPatch {
  leadId: string
  assignedTo?: string | null
  closerId?: string | null
  /** Quem alterou os donos e de onde: gravado na auditoria do lead, na mesma transação. */
  audit: LeadAuditContext
}

export interface ConversationAssigneeSummary {
  id: string
  fullName: string | null
  profileIconUrl: string | null
}

/**
 * Escopo de um evento do webhook: só atinge a mensagem do mesmo sentido (enviada ou recebida)
 * e da conversa com o contato indicado. Evita que um id repetido altere outra conversa.
 */
export interface WhatsAppStudioMessageWebhookScope {
  direction: WhatsAppStudioMessageDirection
  contactPhone: string
}

/** Mensagem com o contexto necessário para editar, apagar e chamar o provider. */
export interface WhatsAppStudioMessageActionRecord {
  id: string
  conversationId: string
  direction: WhatsAppStudioMessageDirection
  type: WhatsAppStudioMessageType
  content: string | null
  sentByProfileId: string | null
  deletedAt: Date | null
  timestamp: Date
  externalMessageId: string | null
  conversation: {
    contactPhone: string
    contactJid: string | null
    connection: { sessionId: string }
  }
}

export interface ConversationLeadLinkSummary {
  id: string
  name: string
  status: LeadStatus | null
  phone: string | null
}

export interface ConversationSummaryRecord {
  id: string
  teamId: string
  connectionId: string
  leadId: string | null
  sdrProfileId: string | null
  closerProfileId: string | null
  responsibleProfileId: string | null
  contactPhone: string
  contactJid: string | null
  contactName: string | null
  contactAvatarUrl: string | null
  lastMessagePreview: string | null
  lastMessageAt: Date | null
  unreadCount: number
  createdAt: Date
  updatedAt: Date
  lead: ConversationLeadSummary | null
  /** Todos os leads vinculados (inclui o principal), na ordem em que foram atrelados. */
  leadLinks: Array<{ lead: ConversationLeadLinkSummary }>
  sdr: ConversationAssigneeSummary | null
  closer: ConversationAssigneeSummary | null
  responsible: ConversationAssigneeSummary | null
}

export interface ConversationMessageRecord {
  id: string
  conversationId: string
  teamId: string
  externalMessageId: string | null
  direction: WhatsAppStudioMessageDirection
  type: WhatsAppStudioMessageType
  content: string | null
  mediaUrl: string | null
  mediaMimeType: string | null
  mediaFileName: string | null
  transcription: string | null
  transcriptionStatus: WhatsAppStudioTranscriptionStatus | null
  transcriptionError: string | null
  transcribedAt: Date | null
  transcriptionAttempts: number
  status: WhatsAppStudioMessageStatus
  sentByProfileId: string | null
  timestamp: Date
  createdAt: Date
  editedAt: Date | null
  deletedAt: Date | null
  deliveredAt: Date | null
  readAt: Date | null
  sentBy: ConversationAssigneeSummary | null
  quotedMessage: {
    id: string
    content: string | null
    direction: WhatsAppStudioMessageDirection
    sentBy: { fullName: string | null } | null
  } | null
}

export interface TeamLeadForWhatsApp {
  id: string
  teamId: string | null
  name: string
  phone: string | null
  status: LeadStatus | null
  assignedTo: string | null
  closerId: string | null
}

export interface TeamMasterWhatsAppNotificationTarget {
  teamId: string
  teamName: string
  masterProfileId: string
  masterSupabaseId: string | null
  masterEmail: string
  masterName: string | null
}

export interface WhatsAppStudioMessageTranscriptionRecord {
  id: string
  conversationId: string
  teamId: string
  type: WhatsAppStudioMessageType
  mediaUrl: string | null
  mediaMimeType: string | null
  mediaFileName: string | null
  deletedAt: Date | null
  transcription: string | null
  transcriptionStatus: WhatsAppStudioTranscriptionStatus | null
  transcriptionError: string | null
  transcribedAt: Date | null
  transcriptionAttempts: number
}

export interface IWhatsAppStudioRepository {
  getBackofficeDapiConfig(): Promise<BackofficeDapiConfigRecord | null>
  findTeamsByIds(ids: string[]): Promise<Array<{ id: string; name: string }>>
  findProfilesByIds(ids: string[]): Promise<Array<{ id: string; fullName: string | null; email: string }>>
  searchProfilesByQuery(
    query: string,
  ): Promise<Array<{ id: string; fullName: string | null; email: string }>>
  findTeamMasterForWhatsAppNotification(
    teamId: string,
  ): Promise<TeamMasterWhatsAppNotificationTarget | null>
  upsertBackofficeDapiConfig(input: {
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
  }): Promise<BackofficeDapiConfigRecord>
  findActiveWhatsAppAddonProduct(): Promise<WhatsAppAddonProductCatalogItem | null>
  findMasterSubscriptionCycle?(teamId: string): Promise<string | null>
  findMasterSubscriptionWindow?(teamId: string): Promise<{ cycle: string | null; nextDueDate: Date | null }>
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
  claimDisconnectFromConnected(
    sessionId: string,
    data: {
      status: WhatsAppStudioConnectionStatus
      phoneNumber?: string | null
      displayName?: string | null
      disconnectedReason?: string | null
    },
  ): Promise<boolean>
  findUniqueLeadMatchByPhone(teamId: string, phoneDigits: string): Promise<LeadMatchForPhone | null>
  upsertConversationFromWebhook(
    input: UpsertWebhookConversationInput,
  ): Promise<UpsertWebhookConversationResult>
  insertMessageIdempotent(input: InsertIdempotentMessageInput): Promise<{ created: boolean; id: string }>
  updateMessageStatusByExternalId(
    teamId: string,
    externalMessageId: string,
    status: WhatsAppStudioMessageStatus,
    at?: Date,
  ): Promise<void>
  updateMessageContentByExternalId(
    teamId: string,
    externalMessageId: string,
    content: string,
    editedAt: Date,
    scope: WhatsAppStudioMessageWebhookScope,
  ): Promise<void>
  markMessageDeletedByExternalId(
    teamId: string,
    externalMessageId: string,
    deletedAt: Date,
    scope: WhatsAppStudioMessageWebhookScope,
  ): Promise<void>
  findMessageForAction(teamId: string, messageId: string): Promise<WhatsAppStudioMessageActionRecord | null>
  updateMessageContent(teamId: string, messageId: string, content: string, editedAt: Date): Promise<void>
  markMessageDeleted(
    teamId: string,
    messageId: string,
    deletedByProfileId: string,
    deletedAt: Date,
  ): Promise<void>
  updateConversationAvatar(conversationId: string, avatarUrl: string): Promise<void>
  updateMessageMediaUrl(teamId: string, messageId: string, mediaUrl: string): Promise<void>
  findProfileNameById?(profileId: string): Promise<string | null>
  findMessageForTranscription(
    teamId: string,
    messageId: string,
  ): Promise<WhatsAppStudioMessageTranscriptionRecord | null>
  claimMessageTranscriptionPending(
    teamId: string,
    messageId: string,
    options?: { regenerate?: boolean; maxAttempts?: number },
  ): Promise<boolean>
  markMessageTranscriptionProcessing(teamId: string, messageId: string): Promise<boolean>
  saveMessageTranscriptionResult(
    teamId: string,
    messageId: string,
    data: {
      status: "pending" | "completed" | "failed"
      transcription?: string | null
      error?: string | null
      transcribedAt?: Date | null
    },
  ): Promise<void>
  listConversations(input: {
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
  }): Promise<{ items: ConversationSummaryRecord[]; nextCursor: string | null }>
  findConversationById(teamId: string, conversationId: string): Promise<ConversationSummaryRecord | null>
  findConversationByPhone(teamId: string, contactPhone: string): Promise<ConversationSummaryRecord | null>
  findConversationByLeadId(teamId: string, leadId: string): Promise<ConversationSummaryRecord | null>
  createConversation(input: {
    teamId: string
    connectionId: string
    leadId: string | null
    sdrProfileId: string | null
    closerProfileId: string | null
    contactPhone: string
    contactName: string | null
    contactAvatarUrl: string | null
  }): Promise<ConversationSummaryRecord>
  findTeamLeadById(teamId: string, leadId: string): Promise<TeamLeadForWhatsApp | null>
  listMessages(input: {
    teamId: string
    conversationId: string
    cursor?: string
    limit: number
  }): Promise<{ items: ConversationMessageRecord[]; nextCursor: string | null }>
  updateConversationAfterOutboundMessage(input: {
    conversationId: string
    lastMessagePreview: string
    lastMessageAt: Date
  }): Promise<void>
  addConversationLeadLink(input: {
    conversationId: string
    teamId: string
    leadId: string
  }): Promise<ConversationSummaryRecord>
  unlinkConversationLead(input: {
    conversationId: string
    leadId: string
  }): Promise<ConversationSummaryRecord>
  updateConversationLeadLink(input: {
    conversationId: string
    teamId: string
    leadId: string | null
    sdrProfileId?: string | null
    closerProfileId?: string | null
    contactAvatarUrl?: string | null
    /** Grava SDR/CLOSER no lead na mesma transação que a conversa. */
    leadOwners?: LeadOwnersPatch
  }): Promise<ConversationSummaryRecord>
  updateConversationAssignment(input: {
    conversationId: string
    sdrProfileId?: string | null
    closerProfileId?: string | null
    responsibleProfileId?: string | null
    /** Grava SDR/CLOSER no lead na mesma transação que a conversa. */
    leadOwners?: LeadOwnersPatch
  }): Promise<ConversationSummaryRecord>
  /** Funções (SDR/CLOSER) do membro no time, ou `null` se ele não pertence ao time. */
  findTeamMemberFunctions(teamId: string, profileId: string): Promise<string[] | null>
  markConversationRead(conversationId: string): Promise<void>
}
