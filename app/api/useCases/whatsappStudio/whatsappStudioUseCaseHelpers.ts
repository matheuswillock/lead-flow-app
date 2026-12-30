import type {
  LeadStatus,
  WhatsAppStudioMessageDirection,
  WhatsAppStudioMessageStatus,
  WhatsAppStudioMessageType,
  WhatsAppStudioTranscriptionStatus,
} from "@prisma/client"
import { Output } from "@/lib/output"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { canViewWhatsAppConversation } from "@/lib/whatsapp-studio/access"
import { hasLeadAccess, type TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import type {
  ConversationMessageRecord,
  ConversationSummaryRecord,
  IWhatsAppStudioRepository,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"

export interface WhatsAppConversationDto {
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
  lead: {
    id: string
    name: string
    status: LeadStatus | null
    phone: string | null
    tags: Array<{ id: string; name: string; color: string }>
  } | null
  /** Todos os leads vinculados; `lead` é o principal dentro desta lista. */
  leads: Array<{
    id: string
    name: string
    status: LeadStatus | null
    phone: string | null
  }>
  sdr: {
    id: string
    fullName: string | null
    profileIconUrl: string | null
  } | null
  closer: {
    id: string
    fullName: string | null
    profileIconUrl: string | null
  } | null
  responsible: {
    id: string
    fullName: string | null
    profileIconUrl: string | null
  } | null
}

export interface WhatsAppMessageDto {
  id: string
  conversationId: string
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
  transcribedAt: string | null
  transcriptionAttempts: number
  status: WhatsAppStudioMessageStatus
  sentByProfileId: string | null
  timestamp: string
  editedAt: string | null
  deletedAt: string | null
  deliveredAt: string | null
  readAt: string | null
  sentBy: { id: string; fullName: string | null; profileIconUrl: string | null } | null
  quoted: {
    id: string
    content: string | null
    direction: WhatsAppStudioMessageDirection
    senderName: string | null
  } | null
}

export interface UseCaseFailure {
  output: Output
  status: number
}

// Quem não tem acesso a leads (sem função SDR e sem gestão) vê só id e status dos leads vinculados.
export function toConversationDto(
  record: ConversationSummaryRecord,
  access: TeamAccess,
): WhatsAppConversationDto {
  const canSeeLeadDetails = access.isMaster || Boolean(hasLeadAccess(access.teamMember))
  return {
    id: record.id,
    teamId: record.teamId,
    connectionId: record.connectionId,
    leadId: record.leadId,
    sdrProfileId: record.sdrProfileId,
    closerProfileId: record.closerProfileId,
    contactPhone: record.contactPhone,
    contactName: record.contactName,
    contactAvatarUrl: record.contactAvatarUrl,
    lastMessagePreview: record.lastMessagePreview,
    lastMessageAt: record.lastMessageAt ? record.lastMessageAt.toISOString() : null,
    unreadCount: record.unreadCount,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    lead: record.lead
      ? {
          id: record.lead.id,
          name: record.lead.name,
          status: record.lead.status,
          phone: record.lead.phone,
          tags: record.lead.tagAssignments.map((assignment) => assignment.tag),
        }
      : null,
    leads: record.leadLinks.map(({ lead }) => ({
      id: lead.id,
      name: canSeeLeadDetails ? lead.name : "Lead restrito",
      status: lead.status,
      phone: canSeeLeadDetails ? lead.phone : null,
    })),
    sdr: record.sdr,
    closer: record.closer,
    responsible: record.responsible,
  }
}

export function toMessageDto(record: ConversationMessageRecord): WhatsAppMessageDto {
  return {
    id: record.id,
    conversationId: record.conversationId,
    externalMessageId: record.externalMessageId,
    direction: record.direction,
    type: record.type,
    content: record.content,
    mediaUrl: record.mediaUrl,
    mediaMimeType: record.mediaMimeType,
    mediaFileName: record.mediaFileName,
    transcription: record.transcription,
    transcriptionStatus: record.transcriptionStatus,
    transcriptionError: record.transcriptionError,
    transcribedAt: record.transcribedAt ? record.transcribedAt.toISOString() : null,
    transcriptionAttempts: record.transcriptionAttempts,
    status: record.status,
    sentByProfileId: record.sentByProfileId,
    timestamp: record.timestamp.toISOString(),
    editedAt: record.editedAt ? record.editedAt.toISOString() : null,
    // Apagada: conteúdo e mídia já vêm nulos do banco.
    deletedAt: record.deletedAt ? record.deletedAt.toISOString() : null,
    deliveredAt: record.deliveredAt ? record.deliveredAt.toISOString() : null,
    readAt: record.readAt ? record.readAt.toISOString() : null,
    sentBy: record.sentBy,
    quoted: record.quotedMessage
      ? {
          id: record.quotedMessage.id,
          content: record.quotedMessage.content,
          direction: record.quotedMessage.direction,
          senderName: record.quotedMessage.sentBy?.fullName ?? null,
        }
      : null,
  }
}

export function buildMessagePreview(
  type: WhatsAppStudioMessageType,
  content: string | null | undefined,
): string {
  const trimmed = content?.trim()
  if (trimmed) return trimmed.slice(0, 140)
  switch (type) {
    case "image":
      return "[Imagem]"
    case "audio":
      return "[Áudio]"
    case "video":
      return "[Vídeo]"
    case "document":
      return "[Documento]"
    default:
      return "[Mensagem]"
  }
}

export async function ensureWhatsAppAddonAccess(
  access: TeamAccess,
  featureAccessService: IFeatureAccessService,
): Promise<UseCaseFailure | null> {
  const hasAccess = await featureAccessService.hasTeamFeatureAccess({
    teamId: access.teamId,
    featureSlug: FEATURE_SLUGS.WHATSAPP,
  })

  if (!hasAccess) {
    return {
      output: new Output(false, [], ["Add-on WhatsApp Studio não habilitado para este time"], null),
      status: 403,
    }
  }

  return null
}

export async function requireVisibleConversation(
  repository: IWhatsAppStudioRepository,
  access: TeamAccess,
  conversationId: string,
): Promise<{ conversation: ConversationSummaryRecord } | { failure: UseCaseFailure }> {
  const conversation = await repository.findConversationById(access.teamId, conversationId)
  if (!conversation) {
    return {
      failure: {
        output: new Output(false, [], ["Conversa não encontrada"], null),
        status: 404,
      },
    }
  }

  if (!canViewWhatsAppConversation(access, conversation)) {
    return {
      failure: {
        output: new Output(false, [], ["Sem permissão para acessar esta conversa"], null),
        status: 403,
      },
    }
  }

  return { conversation }
}

export async function resolveContactAvatarSafe(
  provider: IDApiWhatsAppProvider,
  sessionId: string,
  phone: string,
): Promise<string | null> {
  try {
    return await provider.getContactAvatar({ sessionId, phone })
  } catch {
    return null
  }
}
