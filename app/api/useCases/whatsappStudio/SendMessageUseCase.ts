import type { WhatsAppStudioMessageType } from "@prisma/client"
import { Output } from "@/lib/output"
import { STORAGE_BUCKETS, SupabaseStorageService } from "@/lib/supabase/storage"
import { isArchivedMediaRef, resolveMediaUrl } from "@/lib/whatsapp-studio/media-archive"
import { normalizeExternalMessageId } from "@/lib/whatsapp-studio/message-id"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { isAudioRecordingEnabled } from "@/lib/whatsapp-studio/audio-recording"
import { broadcastWhatsAppStudioEvent } from "@/lib/whatsapp-studio/realtime-broadcast"
import { formatOutboundOperatorText } from "@/lib/whatsapp-studio/outbound-message-format"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"
import type {
  DApiQuotedMessage,
  DApiSendMessageResult,
  IDApiWhatsAppProvider,
} from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import {
  DApiProviderError,
  dApiWhatsAppProvider,
} from "@/app/api/services/whatsappStudio/provider/DApiWhatsAppProvider"
import {
  buildMessagePreview,
  ensureWhatsAppAddonAccess,
  requireVisibleConversation,
  toMessageDto,
  type UseCaseFailure,
} from "./whatsappStudioUseCaseHelpers"

export interface ListMessagesInput {
  access: TeamAccess
  conversationId: string
  cursor?: string
  limit?: number
}

export interface SendMessageInput {
  access: TeamAccess
  conversationId: string
  type: WhatsAppStudioMessageType
  content?: string | null
  mediaUrl?: string | null
  fileName?: string | null
  mimeType?: string | null
  /** Mensagem desta mesma conversa que a nova mensagem responde (citação). */
  replyToMessageId?: string | null
}

export interface UploadMediaInput {
  access: TeamAccess
  conversationId: string
  file: File
  origin?: "voice_recording"
}

export interface UploadMediaDeps {
  uploadFile?: typeof SupabaseStorageService.uploadFile
  createSignedUrl?: typeof SupabaseStorageService.createSignedUrl
}

const OUTBOUND_MEDIA_SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7

/** JID de conta individual a partir do telefone, usado quando a conversa não guardou o JID. */
function toPhoneJid(phone: string): string {
  return `${phone.replace(/\D/g, "")}@s.whatsapp.net`
}

export function inferWhatsAppMediaType(
  mimeType: string,
  fileName?: string,
): Exclude<WhatsAppStudioMessageType, "text"> {
  const normalizedMime = mimeType.trim().toLowerCase()
  if (normalizedMime.startsWith("image/")) return "image"
  if (normalizedMime.startsWith("audio/")) return "audio"
  if (normalizedMime.startsWith("video/")) return "video"

  const ext = fileName?.split(".").pop()?.trim().toLowerCase() ?? ""
  if (["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) return "image"
  if (["mp3", "ogg", "wav", "m4a", "opus"].includes(ext)) return "audio"
  if (["mp4", "webm", "mov"].includes(ext)) return "video"
  return "document"
}

function defaultFeatureAccessService(): IFeatureAccessService {
  return new FeatureAccessService(new FeatureAccessRepository())
}

export class SendMessageUseCase {
  constructor(
    private readonly repository: IWhatsAppStudioRepository = whatsAppStudioRepository,
    private readonly provider: IDApiWhatsAppProvider = dApiWhatsAppProvider,
    private readonly featureAccessService: IFeatureAccessService = defaultFeatureAccessService(),
    private readonly resolveMedia: typeof resolveMediaUrl = resolveMediaUrl,
    private readonly storageDeps: UploadMediaDeps = {},
    private readonly broadcastEvent: typeof broadcastWhatsAppStudioEvent = broadcastWhatsAppStudioEvent,
  ) {}

  async uploadMedia(input: UploadMediaInput): Promise<{ output: Output; status: number }> {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (accessFailure) return accessFailure

    const visible = await requireVisibleConversation(
      this.repository,
      input.access,
      input.conversationId,
    )
    if ("failure" in visible) return visible.failure as UseCaseFailure

    if (input.origin === "voice_recording") {
      const config = await this.repository.getBackofficeDapiConfig()
      const hasWhatsAppBetaAccess =
        (await this.featureAccessService.hasTeamBetaFeatureAccess?.({
          teamId: input.access.teamId,
          featureSlug: FEATURE_SLUGS.WHATSAPP,
        })) ?? false
      if (!config || !isAudioRecordingEnabled(config, input.access.teamId, { hasWhatsAppBetaAccess })) {
        return {
          output: new Output(false, [], ["Gravação de áudio desativada"], null),
          status: 403,
        }
      }
    }

    if (!input.file || input.file.size <= 0) {
      return {
        output: new Output(false, [], ["Selecione um arquivo válido para enviar"], null),
        status: 400,
      }
    }

    const uploadFn =
      this.storageDeps.uploadFile ??
      SupabaseStorageService.uploadFile.bind(SupabaseStorageService)
    const signFn =
      this.storageDeps.createSignedUrl ??
      SupabaseStorageService.createSignedUrl.bind(SupabaseStorageService)

    const entityId = `${input.access.teamId}/${visible.conversation.id}`
    const uploadResult = await uploadFn(
      input.file,
      STORAGE_BUCKETS.WHATSAPP_MEDIA,
      entityId,
      input.file.name || "arquivo",
    )

    if (!uploadResult.success || !uploadResult.fileId) {
      return {
        output: new Output(
          false,
          [],
          [uploadResult.error || "Não foi possível fazer upload do arquivo"],
          null,
        ),
        status: 400,
      }
    }

    const signedResult = await signFn(
      uploadResult.fileId,
      STORAGE_BUCKETS.WHATSAPP_MEDIA,
      OUTBOUND_MEDIA_SIGNED_URL_TTL_SECONDS,
    )

    if (!signedResult.success || !signedResult.signedUrl) {
      return {
        output: new Output(
          false,
          [],
          [signedResult.error || "Não foi possível gerar o link do arquivo"],
          null,
        ),
        status: 500,
      }
    }

    return {
      output: new Output(true, [], [], {
        mediaUrl: signedResult.signedUrl,
        type: inferWhatsAppMediaType(input.file.type, input.file.name),
        fileName: input.file.name || "arquivo",
        mimeType: input.file.type || "application/octet-stream",
        size: input.file.size,
      }),
      status: 201,
    }
  }

  async listMessages(input: ListMessagesInput): Promise<{ output: Output; status: number }> {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (accessFailure) return accessFailure

    const visible = await requireVisibleConversation(
      this.repository,
      input.access,
      input.conversationId,
    )
    if ("failure" in visible) return visible.failure as UseCaseFailure

    const limit = Math.min(Math.max(input.limit ?? 50, 1), 100)
    const { items, nextCursor } = await this.repository.listMessages({
      teamId: input.access.teamId,
      conversationId: visible.conversation.id,
      cursor: input.cursor,
      limit,
    })

    const messages = await Promise.all(
      items.map(async (item) => ({
        ...toMessageDto(item),
        mediaUrl: await this.resolveMedia(item.mediaUrl, {
          teamId: input.access.teamId,
          conversationId: visible.conversation.id,
        }),
      })),
    )

    return {
      output: new Output(true, [], [], {
        messages,
        nextCursor,
      }),
      status: 200,
    }
  }

  async sendMessage(input: SendMessageInput): Promise<{ output: Output; status: number }> {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (accessFailure) return accessFailure

    const visible = await requireVisibleConversation(
      this.repository,
      input.access,
      input.conversationId,
    )
    if ("failure" in visible) return visible.failure as UseCaseFailure

    const validationError = this.validatePayload(input)
    if (validationError) return validationError

    const connection = await this.repository.findConnectionByTeamId(input.access.teamId)
    if (!connection || !connection.isEnabled || connection.status !== "connected") {
      return {
        output: new Output(
          false,
          [],
          ["O WhatsApp do time precisa estar conectado e ativado para enviar mensagens"],
          null,
        ),
        status: 409,
      }
    }

    const replyToMessageId = input.replyToMessageId?.trim() || null
    let quoted: DApiQuotedMessage | undefined
    if (replyToMessageId) {
      const resolved = await this.resolveQuotedMessage({
        teamId: input.access.teamId,
        conversation: visible.conversation,
        replyToMessageId,
        ownPhone: connection.phoneNumber,
      })
      if ("output" in resolved) return resolved
      quoted = resolved
    }

    const operatorName = await this.repository.findProfileNameById?.(input.access.profileId)

    let sendResult: DApiSendMessageResult
    try {
      sendResult = await this.dispatchToProvider({
        sessionId: connection.sessionId,
        to: visible.conversation.contactPhone,
        input,
        operatorName: operatorName ?? null,
        quoted,
      })
    } catch (error) {
      const message =
        error instanceof DApiProviderError
          ? error.message
          : "Falha ao enviar mensagem pelo WhatsApp"
      return {
        output: new Output(false, [], [message], null),
        status: 502,
      }
    }

    const now = new Date()
    const externalMessageId = sendResult.messageId
      ? normalizeExternalMessageId(sendResult.messageId)
      : null
    const inserted = await this.repository.insertMessageIdempotent({
      conversationId: visible.conversation.id,
      teamId: input.access.teamId,
      externalMessageId: externalMessageId,
      direction: "outbound",
      type: input.type,
      content: input.content?.trim() ?? null,
      mediaUrl: input.mediaUrl?.trim() ?? null,
      mediaMimeType: input.mimeType?.trim() ?? null,
      mediaFileName: input.fileName?.trim() ?? null,
      status: "sent",
      sentByProfileId: input.access.profileId,
      timestamp: now,
      quotedMessageId: replyToMessageId,
    })

    await this.repository.updateConversationAfterOutboundMessage({
      conversationId: visible.conversation.id,
      lastMessagePreview: buildMessagePreview(input.type, input.content),
      lastMessageAt: now,
    })

    await this.broadcastEvent(input.access.teamId, {
      type: "message",
      conversationId: visible.conversation.id,
      direction: "outbound",
    }).catch(() => null)

    return {
      output: new Output(true, ["Mensagem enviada"], [], {
        id: inserted.id,
        conversationId: visible.conversation.id,
        externalMessageId,
        direction: "outbound",
        type: input.type,
        content: input.content?.trim() ?? null,
        mediaUrl: input.mediaUrl?.trim() ?? null,
        mediaMimeType: input.mimeType?.trim() ?? null,
        mediaFileName: input.fileName?.trim() ?? null,
        status: "sent",
        sentByProfileId: input.access.profileId,
        timestamp: now.toISOString(),
        quotedMessageId: replyToMessageId,
      }),
      status: 201,
    }
  }

  /**
   * Resolve a mensagem citada para o payload do provider. Retorna um `UseCaseFailure`
   * (com `output`) quando a citação é inválida; nunca cita mensagem de outra conversa.
   */
  private async resolveQuotedMessage(params: {
    teamId: string
    conversation: { id: string; contactPhone: string; contactJid: string | null }
    replyToMessageId: string
    ownPhone: string | null
  }): Promise<DApiQuotedMessage | UseCaseFailure> {
    const { teamId, conversation, replyToMessageId, ownPhone } = params
    const target = await this.repository.findMessageForAction(teamId, replyToMessageId)
    if (!target || target.conversationId !== conversation.id) {
      return {
        output: new Output(false, [], ["A mensagem citada não pertence a esta conversa"], null),
        status: 400,
      }
    }
    if (!target.externalMessageId) {
      return {
        output: new Output(false, [], ["A mensagem citada ainda não foi enviada pelo WhatsApp"], null),
        status: 400,
      }
    }

    const contactJid = conversation.contactJid ?? toPhoneJid(conversation.contactPhone)
    let participantJid = contactJid
    if (target.direction === "outbound") {
      if (!ownPhone) {
        return {
          output: new Output(
            false,
            [],
            ["Não foi possível identificar o número do WhatsApp do time para citar esta mensagem"],
            null,
          ),
          status: 409,
        }
      }
      participantJid = toPhoneJid(ownPhone)
    }

    return {
      externalMessageId: target.externalMessageId,
      participantJid,
      remoteJid: contactJid,
      text: buildMessagePreview(target.type, target.content),
    }
  }

  private validatePayload(input: SendMessageInput): UseCaseFailure | null {
    if (input.type === "text") {
      if (!input.content || !input.content.trim()) {
        return {
          output: new Output(false, [], ["Informe o texto da mensagem"], null),
          status: 400,
        }
      }
      return null
    }

    if (!input.mediaUrl || !input.mediaUrl.trim()) {
      return {
        output: new Output(false, [], ["Informe a URL da mídia para este tipo de mensagem"], null),
        status: 400,
      }
    }

    // `storage:` é referência interna do arquivador; aceitar do cliente permitiria assinar
    // arquivo de outro time na listagem.
    if (isArchivedMediaRef(input.mediaUrl.trim())) {
      return {
        output: new Output(false, [], ["URL da mídia inválida"], null),
        status: 400,
      }
    }

    return null
  }

  private async dispatchToProvider(params: {
    sessionId: string
    to: string
    input: SendMessageInput
    operatorName?: string | null
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult> {
    const { sessionId, to, input, operatorName, quoted } = params
    const rawCaption = input.content?.trim()
    const caption = rawCaption ? formatOutboundOperatorText(rawCaption, operatorName) : undefined
    const mediaUrl = input.mediaUrl?.trim() ?? ""

    switch (input.type) {
      case "text":
        return this.provider.sendText({
          sessionId,
          to,
          text: formatOutboundOperatorText(input.content, operatorName),
          quoted,
        })
      case "image":
        return this.provider.sendImage({ sessionId, to, image: mediaUrl, caption, quoted })
      case "audio":
        return this.provider.sendAudio({ sessionId, to, audio: mediaUrl, ptt: true, quoted })
      case "video":
        return this.provider.sendVideo({ sessionId, to, video: mediaUrl, caption, quoted })
      case "document":
        return this.provider.sendDocument({
          sessionId,
          to,
          document: mediaUrl,
          fileName: input.fileName?.trim() || undefined,
          mimetype: input.mimeType?.trim() || undefined,
          caption,
          quoted,
        })
      default:
        throw new DApiProviderError("Tipo de mensagem não suportado", 400)
    }
  }
}

export const sendMessageUseCase = new SendMessageUseCase()
