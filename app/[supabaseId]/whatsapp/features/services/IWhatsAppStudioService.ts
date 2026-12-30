import type { Lead } from "@/app/[supabaseId]/board/features/context/BoardTypes"
import type {
  WhatsAppConnectionStateResponse,
  WhatsAppContactProfile,
  WhatsAppConversation,
  WhatsAppMessage,
  WhatsAppMessagePatch,
  WhatsAppMessageTranscriptionResult,
  WhatsAppMessageType,
  WhatsAppTeamLeadOption,
  WhatsAppTeamTag,
} from "../context/WhatsAppStudioTypes"
import type {
  ConversationListFilters,
  LeadTagOption,
  TeamMemberOption,
} from "../context/WhatsAppStudioFilterTypes"

export interface StartConversationPayload {
  leadId?: string | null
  phone?: string | null
  initialMessage?: string | null
}

export interface SendMessagePayload {
  type: WhatsAppMessageType
  content?: string | null
  mediaUrl?: string | null
  fileName?: string | null
  mimeType?: string | null
  replyToMessageId?: string | null
}

/** De onde veio o arquivo: o servidor bloqueia gravações quando a flag está desligada. */
export type MediaUploadOrigin = "voice_recording"

export interface UploadedWhatsAppMedia {
  mediaUrl: string
  type: Exclude<WhatsAppMessageType, "text">
  fileName: string
  mimeType: string
  size: number
}

export interface AssignConversationPayload {
  responsibleProfileId?: string | null
  sdrProfileId?: string | null
  closerProfileId?: string | null
}

export interface IWhatsAppStudioService {
  getConnectionState(teamId: string): Promise<WhatsAppConnectionStateResponse>
  getContactProfile(teamId: string, conversationId: string): Promise<WhatsAppContactProfile>
  connect(teamId: string): Promise<WhatsAppConnectionStateResponse>
  disconnect(teamId: string): Promise<WhatsAppConnectionStateResponse>
  toggleEnabled(teamId: string, isEnabled: boolean): Promise<WhatsAppConnectionStateResponse>
  createAddonCheckout(teamId: string): Promise<{ checkoutUrl: string }>
  listConversations(
    teamId: string,
    params?: {
      search?: string
      leadId?: string
      cursor?: string
      limit?: number
      filters?: ConversationListFilters
    },
  ): Promise<{ conversations: WhatsAppConversation[]; nextCursor: string | null }>
  startOrGetConversation(
    teamId: string,
    payload: StartConversationPayload,
  ): Promise<{ conversation: WhatsAppConversation; initialMessage: WhatsAppMessage | null }>
  listMessages(
    teamId: string,
    conversationId: string,
    params?: { cursor?: string; limit?: number },
  ): Promise<{ messages: WhatsAppMessage[]; nextCursor: string | null }>
  sendMessage(
    teamId: string,
    conversationId: string,
    payload: SendMessagePayload,
  ): Promise<WhatsAppMessage>
  uploadConversationMedia(
    teamId: string,
    conversationId: string,
    file: File,
    origin?: MediaUploadOrigin,
  ): Promise<UploadedWhatsAppMedia>
  linkLead(
    teamId: string,
    conversationId: string,
    leadId: string | null,
    action?: "link" | "unlink",
  ): Promise<WhatsAppConversation>
  assignConversation(
    teamId: string,
    conversationId: string,
    payload: AssignConversationPayload,
  ): Promise<WhatsAppConversation>
  markAsRead(teamId: string, conversationId: string): Promise<void>
  searchTeamLeads(supabaseId: string, teamId: string, search?: string): Promise<WhatsAppTeamLeadOption[]>
  // --- chat-thread ---
  editMessage(
    teamId: string,
    conversationId: string,
    messageId: string,
    content: string,
  ): Promise<WhatsAppMessagePatch>
  deleteMessage(teamId: string, conversationId: string, messageId: string): Promise<WhatsAppMessagePatch>
  transcribeMessage(
    teamId: string,
    conversationId: string,
    messageId: string,
    options?: { regenerate?: boolean },
  ): Promise<WhatsAppMessageTranscriptionResult>
  getLeadById(supabaseId: string, teamId: string, leadId: string): Promise<Lead | null>
  listTeamLeadTags(supabaseId: string, teamId: string): Promise<WhatsAppTeamTag[]>
  addLeadTag(supabaseId: string, teamId: string, leadId: string, tagId: string): Promise<void>
  removeLeadTag(supabaseId: string, teamId: string, leadId: string, tagId: string): Promise<void>

  // --- conversation-list ---
  listTeamTags(supabaseId: string, teamId: string): Promise<LeadTagOption[]>
  createTeamTag(
    supabaseId: string,
    teamId: string,
    payload: { name: string; color: string },
  ): Promise<LeadTagOption>
  updateTeamTag(
    supabaseId: string,
    teamId: string,
    tagId: string,
    payload: { name: string; color: string },
  ): Promise<LeadTagOption>
  deleteTeamTag(supabaseId: string, teamId: string, tagId: string): Promise<void>
  listTeamMemberOptions(supabaseId: string, teamId: string): Promise<TeamMemberOption[]>
  // --- create-lead ---
  createLeadAndLink(
    supabaseId: string,
    teamId: string,
    conversationId: string,
    payload: { name: string; phone?: string | null },
  ): Promise<WhatsAppConversation>
}
