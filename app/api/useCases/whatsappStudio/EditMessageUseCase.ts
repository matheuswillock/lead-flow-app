import { Output } from "@/lib/output"
import {
  checkEditWhatsAppMessage,
  type WhatsAppMessageActionDenial,
} from "@/lib/whatsapp-studio/message-actions"
import { broadcastWhatsAppStudioEvent } from "@/lib/whatsapp-studio/realtime-broadcast"
import { formatOutboundOperatorText } from "@/lib/whatsapp-studio/outbound-message-format"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import { dApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/DApiWhatsAppProvider"
import {
  ensureWhatsAppAddonAccess,
  requireVisibleConversation,
  type UseCaseFailure,
} from "./whatsappStudioUseCaseHelpers"
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"

export interface EditMessageInput {
  access: TeamAccess
  messageId: string
  text: string
  now?: Date
}

const DENIAL_STATUS: Record<WhatsAppMessageActionDenial, number> = {
  not_outbound: 409,
  already_deleted: 409,
  not_text: 409,
  not_author: 403,
  edit_window_expired: 409,
  not_allowed_to_delete: 403,
}

export class EditMessageUseCase {
  constructor(
    private readonly repository: IWhatsAppStudioRepository = whatsAppStudioRepository,
    private readonly provider: Pick<IDApiWhatsAppProvider, "editMessage"> = dApiWhatsAppProvider,
    private readonly broadcastEvent: typeof broadcastWhatsAppStudioEvent = broadcastWhatsAppStudioEvent,
    private readonly featureAccessService: IFeatureAccessService = new FeatureAccessService(new FeatureAccessRepository()),
  ) {}

  async execute(input: EditMessageInput): Promise<{ output: Output; status: number }> {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (accessFailure) return accessFailure

    const text = input.text.trim()
    if (!text) {
      return { output: new Output(false, [], ["Informe o novo texto da mensagem"], null), status: 400 }
    }

    const message = await this.repository.findMessageForAction(input.access.teamId, input.messageId)
    if (!message) {
      return { output: new Output(false, [], ["Mensagem não encontrada"], null), status: 404 }
    }

    const visible = await requireVisibleConversation(
      this.repository,
      input.access,
      message.conversationId,
    )
    if ("failure" in visible) return visible.failure as UseCaseFailure

    const now = input.now ?? new Date()
    const decision = checkEditWhatsAppMessage(message, input.access.profileId, now)
    if (!decision.allowed) {
      return {
        output: new Output(false, [], [editDenialMessage(decision.reason)], null),
        status: DENIAL_STATUS[decision.reason],
      }
    }

    if (!message.externalMessageId) {
      return {
        output: new Output(false, [], ["Esta mensagem não tem identificação no WhatsApp"], null),
        status: 409,
      }
    }

    const connection = await this.repository.findConnectionByTeamId(input.access.teamId)
    if (!connection || !connection.isEnabled || connection.status !== "connected") {
      return {
        output: new Output(false, [], ["O WhatsApp do time precisa estar conectado para editar"], null),
        status: 409,
      }
    }

    const operatorName = await this.repository.findProfileNameById?.(input.access.profileId)
    const providerText = formatOutboundOperatorText(text, operatorName)

    try {
      await this.provider.editMessage({
        sessionId: connection.sessionId,
        to: message.conversation.contactPhone,
        externalMessageId: message.externalMessageId,
        text: providerText,
      })
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Erro desconhecido"
      return { output: new Output(false, [], [`Não foi possível editar: ${reason}`], null), status: 502 }
    }

    await this.repository.updateMessageContent(input.access.teamId, message.id, text, now)
    await this.broadcastEvent(input.access.teamId, {
      type: "message",
      conversationId: message.conversationId,
      direction: "outbound",
    }).catch(() => null)

    return {
      output: new Output(true, ["Mensagem editada"], [], {
        messageId: message.id,
        content: text,
        editedAt: now.toISOString(),
      }),
      status: 200,
    }
  }
}

function editDenialMessage(reason: WhatsAppMessageActionDenial): string {
  switch (reason) {
    case "not_author":
      return "Só quem enviou a mensagem pode editá-la"
    case "edit_window_expired":
      return "O WhatsApp só permite editar mensagens até 15 minutos após o envio"
    case "not_text":
      return "Só mensagens de texto podem ser editadas"
    case "already_deleted":
      return "Esta mensagem foi apagada"
    default:
      return "Esta mensagem não pode ser editada"
  }
}

export const editMessageUseCase = new EditMessageUseCase()
