export type WhatsAppConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "logged_out"
  | "qrcode_timeout"

export type WhatsAppMessageDirection = "inbound" | "outbound"
export type WhatsAppMessageType = "text" | "image" | "audio" | "video" | "document"
export type WhatsAppMessageStatus = "pending" | "sent" | "delivered" | "read" | "failed"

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

export interface WhatsAppConnectionStateResponse {
  hasAddonAccess: boolean
  canManage: boolean
  connection: TeamWhatsAppConnection | null
}

export interface WhatsAppConversationLead {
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
  sdr: WhatsAppConversationAssignee | null
  closer: WhatsAppConversationAssignee | null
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
  status: WhatsAppMessageStatus
  sentByProfileId: string | null
  timestamp: string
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
