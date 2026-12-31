import type {
  WhatsAppStudioConnectionStatus,
  WhatsAppStudioMessageType,
} from "@prisma/client"
import { Output } from "@/lib/output"
import { createEmailService } from "@/lib/services/EmailService"
import { buildWhatsAppDisconnectedEmail } from "@/lib/emails/buildWhatsAppDisconnectedEmail"
import { getFullUrl } from "@/lib/utils/app-url"
import {
  publishWhatsAppStudioMediaArchive,
  type WhatsAppStudioMediaArchivePayload,
} from "@/lib/queues/whatsapp-studio-media-archive"
import { isArchivedMediaRef } from "@/lib/whatsapp-studio/media-archive"
import { isWhatsAppAvatarUrlExpired } from "@/lib/whatsapp-studio/avatar-url"
import { normalizeExternalMessageId } from "@/lib/whatsapp-studio/message-id"
import { broadcastWhatsAppStudioEvent } from "@/lib/whatsapp-studio/realtime-broadcast"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import {
  dApiWhatsAppProvider,
  normalizeDapiPhone,
} from "@/app/api/services/whatsappStudio/provider/DApiWhatsAppProvider"

export interface DApiWebhookPayload {
  event?: string
  sessionId?: string
  data?: Record<string, unknown>
  timestamp?: string
  traceId?: string
}

function mapConnectionStatus(rawStatus: unknown): WhatsAppStudioConnectionStatus {
  switch (rawStatus) {
    case "connected":
      return "connected"
    case "logged_out":
      return "logged_out"
    case "qrcode_timeout":
      return "qrcode_timeout"
    case "disconnected":
      return "disconnected"
    default:
      return "connecting"
  }
}

function mapMessageType(rawType: unknown): WhatsAppStudioMessageType {
  switch (rawType) {
    case "image":
      return "image"
    case "audio":
      return "audio"
    case "video":
      return "video"
    case "document":
      return "document"
    default:
      return "text"
  }
}

/** Resposta recebida: a D-API manda o id citado em `context_info.quoted_message_id` (ou `stanza_id`). */
function extractQuotedExternalId(contextInfo: unknown): string | null {
  if (!contextInfo || typeof contextInfo !== "object") return null
  const info = contextInfo as Record<string, unknown>
  const raw =
    (typeof info.quoted_message_id === "string" && info.quoted_message_id) ||
    (typeof info.stanza_id === "string" && info.stanza_id) ||
    null
  return raw ? normalizeExternalMessageId(raw) : null
}

function extractPhoneFromJid(jid: unknown): string {
  if (typeof jid !== "string") return ""
  const base = jid.split("@")[0] ?? ""
  return normalizeDapiPhone(base)
}

function buildPreview(type: WhatsAppStudioMessageType, content: string | null): string {
  if (content && content.trim().length > 0) return content.trim().slice(0, 140)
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
      return ""
  }
}

export class ProcessDApiWebhookUseCase {
  constructor(
    private readonly repository: Pick<
      IWhatsAppStudioRepository,
      | "findConnectionByWebhookToken"
      | "updateConnectionBySessionId"
      | "claimDisconnectFromConnected"
      | "findUniqueLeadMatchByPhone"
      | "upsertConversationFromWebhook"
      | "insertMessageIdempotent"
      | "updateMessageStatusByExternalId"
      | "updateMessageContentByExternalId"
      | "markMessageDeletedByExternalId"
      | "updateConversationAvatar"
    > = whatsAppStudioRepository,
    private readonly provider: Pick<IDApiWhatsAppProvider, "getContactAvatar"> = dApiWhatsAppProvider,
    private readonly enqueueMediaArchive: (
      payload: WhatsAppStudioMediaArchivePayload,
    ) => Promise<unknown> = publishWhatsAppStudioMediaArchive,
    private readonly broadcastEvent: typeof broadcastWhatsAppStudioEvent = broadcastWhatsAppStudioEvent,
    private readonly notifyDisconnected: (input: {
      teamId: string
      connectionId: string
      reason: string | null
    }) => Promise<void> = async ({ teamId, connectionId, reason }) => {
      const target = await whatsAppStudioRepository.findTeamMasterForWhatsAppNotification(teamId)
      if (!target) return
      const reconnectUrl = target.masterSupabaseId
        ? getFullUrl(`/${target.masterSupabaseId}/whatsapp/configuracoes`)
        : getFullUrl("/sign-in")
      const emailService = createEmailService()
      const result = await emailService.sendEmailWithProfileTracking(
        {
          to: [target.masterEmail],
          subject: `Corretor Studio - WhatsApp desconectado (${target.teamName})`,
          html: buildWhatsAppDisconnectedEmail({
            masterName: target.masterName ?? target.masterEmail,
            teamName: target.teamName,
            reconnectUrl,
            reason,
          }),
        },
        {
          category: "other",
          sourceType: "whatsapp_studio_disconnected",
          sourceId: connectionId,
          profileId: target.masterProfileId,
        },
      )
      if (!result.success) {
        console.error(
          "[ProcessDApiWebhookUseCase] Falha ao enviar e-mail de desconexão:",
          result.error,
        )
      }
    },
  ) {}

  async execute(webhookToken: string, payload: DApiWebhookPayload): Promise<Output> {
    const connection = await this.repository.findConnectionByWebhookToken(webhookToken)
    if (!connection) {
      return new Output(false, [], ["Webhook não encontrado"], null)
    }

    if (!payload.sessionId || payload.sessionId !== connection.sessionId) {
      return new Output(false, [], ["sessionId inválido para este webhook"], null)
    }

    const event = payload.event ?? ""
    const data = payload.data ?? {}

    if (event === "connection.qrcode") {
      await this.repository.updateConnectionBySessionId(connection.sessionId, {
        status: "connecting",
        qrCode: typeof data.qr === "string" ? data.qr : null,
        qrCodeImage: typeof data.qrImage === "string" ? data.qrImage : null,
      })
      return new Output(true, ["QR Code atualizado"], [], { processed: true })
    }

    if (event === "connection.status") {
      const nextStatus = mapConnectionStatus(data.status)
      const reason = typeof data.reason === "string" ? data.reason : null
      const phonePayload = typeof data.phone === "string" ? { phoneNumber: normalizeDapiPhone(data.phone) } : {}
      const namePayload = typeof data.name === "string" ? { displayName: data.name } : {}
      const reasonPayload = reason ? { disconnectedReason: reason } : {}

      let claimedDisconnect = false
      if (nextStatus === "disconnected" || nextStatus === "logged_out") {
        claimedDisconnect = await this.repository.claimDisconnectFromConnected(connection.sessionId, {
          status: nextStatus,
          ...phonePayload,
          ...namePayload,
          ...reasonPayload,
        })
      }

      if (!claimedDisconnect) {
        await this.repository.updateConnectionBySessionId(connection.sessionId, {
          status: nextStatus,
          ...phonePayload,
          ...namePayload,
          ...(nextStatus === "connected"
            ? { qrCode: null, qrCodeImage: null, connectedAt: new Date(), disconnectedReason: null }
            : {}),
          ...reasonPayload,
        })
      }

      await this.broadcastEvent(connection.teamId, { type: "connection", status: nextStatus }).catch(() => null)
      if (claimedDisconnect) {
        await this.notifyDisconnected({
          teamId: connection.teamId,
          connectionId: connection.id,
          reason,
        }).catch((error) => {
          console.error("[ProcessDApiWebhookUseCase] Falha ao enviar e-mail de desconexão:", error)
        })
      }
      return new Output(true, ["Status de conexão atualizado"], [], { processed: true })
    }

    // Edição chega como mensagem comum com type "edited_message": atualiza a original, não cria outra.
    if ((event === "messages.received" || event === "messages.sent") && data.type === "edited_message") {
      const editInfo = (data.data && typeof data.data === "object" ? data.data : {}) as Record<string, unknown>
      const originalId =
        typeof editInfo.original_message_id === "string"
          ? normalizeExternalMessageId(editInfo.original_message_id)
          : null
      if (!originalId || typeof data.message !== "string") {
        return new Output(true, ["Edição sem mensagem original"], [], { skipped: true })
      }
      const editedAt = typeof data.timestamp === "number" ? new Date(data.timestamp) : new Date()
      // Edição enviada pela sessão usa o destinatário; recebida, o remetente. O sentido vem do evento.
      const isSentEvent = event === "messages.sent"
      const peer = (isSentEvent ? data.to : data.from) as { jid?: unknown } | undefined
      const contactPhone = extractPhoneFromJid(peer?.jid)
      if (!contactPhone) {
        return new Output(true, ["Edição sem contato identificável"], [], { skipped: true })
      }
      await this.repository.updateMessageContentByExternalId(
        connection.teamId,
        originalId,
        data.message,
        editedAt,
        { direction: isSentEvent ? "outbound" : "inbound", contactPhone },
      )
      await this.broadcastEvent(connection.teamId, { type: "message_changed" }).catch(() => null)
      return new Output(true, ["Mensagem editada"], [], { processed: true })
    }

    if (event === "message.deleted") {
      const deletedId = typeof data.message_id === "string" ? normalizeExternalMessageId(data.message_id) : null
      if (!deletedId) {
        return new Output(true, ["Exclusão sem id de mensagem"], [], { skipped: true })
      }
      const contactPhone = extractPhoneFromJid(data.chat_jid)
      if (!contactPhone) {
        return new Output(true, ["Exclusão sem contato identificável"], [], { skipped: true })
      }
      await this.repository.markMessageDeletedByExternalId(connection.teamId, deletedId, new Date(), {
        direction: data.is_from_me === true ? "outbound" : "inbound",
        contactPhone,
      })
      await this.broadcastEvent(connection.teamId, { type: "message_changed" }).catch(() => null)
      return new Output(true, ["Mensagem apagada"], [], { processed: true })
    }

    if (event === "messages.received" || event === "messages.sent") {
      if (data.is_group === true) {
        return new Output(true, ["Mensagem de grupo ignorada"], [], { skipped: true })
      }

      const fromMe = event === "messages.sent" || data.fromMe === true
      const fromObj = (data.from && typeof data.from === "object" ? data.from : {}) as Record<
        string,
        unknown
      >
      const toObj = (data.to && typeof data.to === "object" ? data.to : {}) as Record<
        string,
        unknown
      >

      const peerObj = fromMe ? toObj : fromObj
      const contactJid = typeof peerObj.jid === "string" ? peerObj.jid : null
      const contactPhone = extractPhoneFromJid(contactJid)
      if (!contactPhone) {
        return new Output(true, ["Evento sem telefone identificável"], [], { skipped: true })
      }

      const contactName =
        (typeof data.from_name === "string" && !fromMe ? data.from_name : null) ??
        (typeof peerObj.name === "string" ? peerObj.name : null)

      const mediaData = (
        data.media_data && typeof data.media_data === "object" ? data.media_data : {}
      ) as Record<string, unknown>

      const messageType = mapMessageType(data.type)
      const content =
        (typeof data.message === "string" && data.message) ||
        (typeof mediaData.caption === "string" && mediaData.caption) ||
        null

      const rawTs = typeof data.timestamp === "number" ? data.timestamp : Date.now()
      const messageTimestamp = new Date(rawTs > 1e12 ? rawTs : rawTs * 1000)

      const leadMatch = await this.repository.findUniqueLeadMatchByPhone(
        connection.teamId,
        contactPhone,
      )

      const conversation = await this.repository.upsertConversationFromWebhook({
        teamId: connection.teamId,
        connectionId: connection.id,
        contactPhone,
        contactJid,
        contactName,
        leadId: leadMatch?.id ?? null,
        sdrProfileId: leadMatch?.assignedTo ?? null,
        closerProfileId: leadMatch?.closerId ?? null,
        lastMessagePreview: buildPreview(messageType, content),
        lastMessageAt: messageTimestamp,
        incrementUnread: !fromMe,
      })

      const externalMessageId =
        typeof data.id === "string" ? normalizeExternalMessageId(data.id) : null
      // `storage:` é referência interna criada só pelo arquivador; nunca vem de fora.
      const sourceMediaUrl =
        typeof data.media_url === "string" && !isArchivedMediaRef(data.media_url)
          ? data.media_url
          : null
      const mediaMimeType = typeof mediaData.mimetype === "string" ? mediaData.mimetype : null
      const mediaFileName = typeof mediaData.filename === "string" ? mediaData.filename : null
      const inserted = await this.repository.insertMessageIdempotent({
        conversationId: conversation.id,
        teamId: connection.teamId,
        externalMessageId,
        direction: fromMe ? "outbound" : "inbound",
        type: messageType,
        content,
        mediaUrl: sourceMediaUrl,
        mediaMimeType,
        mediaFileName,
        status: fromMe ? "sent" : "delivered",
        sentByProfileId: null,
        timestamp: messageTimestamp,
        quotedExternalMessageId: extractQuotedExternalId(data.context_info),
      })

      // O link da D-API expira: o download e a cópia para o bucket rodam na fila, fora deste
      // request. Se publicar falhar, a mensagem segue com o link original.
      if (inserted.created && sourceMediaUrl) {
        await this.enqueueMediaArchive({
          teamId: connection.teamId,
          conversationId: conversation.id,
          messageId: inserted.id,
          sourceUrl: sourceMediaUrl,
          mimeType: mediaMimeType,
          fileName: mediaFileName,
        }).catch((error) => {
          console.error("[ProcessDApiWebhookUseCase] whatsapp_studio_media_archive_publish_failed", error)
        })
      }

      if (isWhatsAppAvatarUrlExpired(conversation.contactAvatarUrl)) {
        const avatarUrl = await this.provider
          .getContactAvatar({ sessionId: connection.sessionId, phone: contactPhone })
          .catch(() => null)
        if (avatarUrl) {
          await this.repository.updateConversationAvatar(conversation.id, avatarUrl).catch(() => null)
        }
      }

      await this.broadcastEvent(connection.teamId, {
        type: "message",
        conversationId: conversation.id,
        direction: fromMe ? "outbound" : "inbound",
      }).catch(() => null)

      return new Output(true, ["Mensagem processada"], [], { processed: true })
    }

    if (event === "message.delivered" || event === "message.read") {
      // D-API envia `message_id` em message.delivered/read; os demais ficam por compatibilidade.
      const rawMessageId =
        (typeof data.message_id === "string" && data.message_id) ||
        (typeof data.id === "string" && data.id) ||
        (typeof data.messageId === "string" && data.messageId) ||
        null

      if (rawMessageId) {
        const nextMessageStatus = event === "message.read" ? "read" : "delivered"
        await this.repository.updateMessageStatusByExternalId(
          connection.teamId,
          normalizeExternalMessageId(rawMessageId),
          nextMessageStatus,
        )
        await this.broadcastEvent(connection.teamId, {
          type: "message_status",
          status: nextMessageStatus,
        }).catch(() => null)
      }
      return new Output(true, ["Status de mensagem atualizado"], [], { processed: true })
    }

    return new Output(true, ["Evento ignorado"], [], { skipped: true })
  }
}

export const processDApiWebhookUseCase = new ProcessDApiWebhookUseCase()
