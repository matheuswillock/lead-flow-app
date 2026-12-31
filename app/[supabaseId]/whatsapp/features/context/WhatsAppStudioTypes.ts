export type WhatsAppConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "logged_out"
  | "qrcode_timeout"

export type WhatsAppMessageDirection = "inbound" | "outbound"
export type WhatsAppMessageType = "text" | "image" | "audio" | "video" | "document"
export type WhatsAppMessageStatus = "pending" | "sent" | "delivered" | "read" | "failed"
export type WhatsAppTranscriptionStatus = "pending" | "processing" | "completed" | "failed"

export interface TeamWhatsAppConnection {
  id: string
  teamId: string
  status: WhatsAppConnectionStatus
  isEnabled: boolean
  phoneNumber: string | null
  displayName: string | null
  qrCode: string | null
  qrCodeImage: string | null
  connectedAt: string | null
  disconnectedReason: string | null
}

import type { AddonCycleOption } from "@/lib/whatsapp-studio/addon-cycles"

export interface WhatsAppConnectionStateResponse {
  hasAddonAccess: boolean
  /** Liberações do backoffice para este time. */
  features?: {
    audioRecording: boolean
    audioTranscription?: boolean
    audioTranscriptionView?: boolean
  }
  canManage: boolean
  /** Oferta do add-on quando o time ainda não possui acesso ativo. */
  addonOffer?: {
    monthlyPrice: number
    currentSubscriptionCycle: string | null
    allowedCycles: AddonCycleOption[]
  }
  connection: TeamWhatsAppConnection | null
}

export interface WhatsAppContactProfile {
  phone: string | null
  contactName: string | null
  pushName: string | null
  username: string | null
  isBusiness: boolean
  isOfficial: boolean
  isOnWhatsApp: boolean
  status: string | null
  avatar: string | null
  businessProfile?: Record<string, unknown>
}

export interface WhatsAppTeamTag {
  id: string
  name: string
  color: string
}

export interface WhatsAppConversationLead {
  id: string
  name: string
  status: string | null
  phone: string | null
  tags: WhatsAppTeamTag[]
}

export interface WhatsAppConversationLinkedLead {
  id: string
  name: string
  status: string | null
  phone: string | null
}

export interface WhatsAppConversationAssignee {
  id: string
  fullName: string | null
  profileIconUrl: string | null
}

export interface WhatsAppConversation {
  id: string
  teamId: string
  connectionId: string
  leadId: string | null
  sdrProfileId: string | null
  closerProfileId: string | null
  contactPhone: string
  contactName: string | null
  contactAvatarUrl: string | null
  lastMessagePreview: string | null
  lastMessageAt: string | null
  unreadCount: number
  createdAt: string
  updatedAt: string
  lead: WhatsAppConversationLead | null
  leads: WhatsAppConversationLinkedLead[]
  sdr: WhatsAppConversationAssignee | null
  closer: WhatsAppConversationAssignee | null
  responsible: WhatsAppConversationAssignee | null
}

export interface WhatsAppMessage {
  id: string
  conversationId: string
  externalMessageId: string | null
  direction: WhatsAppMessageDirection
  type: WhatsAppMessageType
  content: string | null
  mediaUrl: string | null
  mediaMimeType: string | null
  mediaFileName: string | null
  transcription?: string | null
  transcriptionStatus?: WhatsAppTranscriptionStatus | null
  transcriptionError?: string | null
  transcribedAt?: string | null
  transcriptionAttempts?: number
  status: WhatsAppMessageStatus
  sentByProfileId: string | null
  timestamp: string
  editedAt: string | null
  deletedAt: string | null
  deliveredAt: string | null
  readAt: string | null
  sentBy: WhatsAppConversationAssignee | null
  quoted: WhatsAppQuotedMessage | null
}

export interface WhatsAppMessageTranscriptionResult {
  transcription: string | null
  transcriptionStatus: WhatsAppTranscriptionStatus
  transcriptionError: string | null
  transcribedAt: string | null
  transcriptionAttempts?: number
  cached: boolean
}

export interface WhatsAppQuotedMessage {
  id: string
  content: string | null
  direction: WhatsAppMessageDirection
  senderName: string | null
}

export interface WhatsAppTeamLeadOption {
  id: string
  name: string
  phone: string | null
  status: string | null
  assignedTo: string | null
  closerId: string | null
}

export interface WhatsAppTeamOperatorOption {
  profileId: string
  fullName: string | null
  email: string
  profileIconUrl: string | null
  functions: string[]
}

// Resposta de editar e apagar: a API devolve só os campos alterados da mensagem.
export interface WhatsAppMessagePatch {
  messageId: string
  content?: string
  editedAt?: string
  deletedAt?: string
}
