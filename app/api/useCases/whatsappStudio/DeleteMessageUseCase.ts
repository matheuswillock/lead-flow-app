import { Output } from "@/lib/output"
import { checkDeleteWhatsAppMessage } from "@/lib/whatsapp-studio/message-actions"
import { broadcastWhatsAppStudioEvent } from "@/lib/whatsapp-studio/realtime-broadcast"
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

export interface DeleteMessageInput {
  access: TeamAccess
  messageId: string
  now?: Date
}

export class DeleteMessageUseCase {
  constructor(
    private readonly repository: IWhatsAppStudioRepository = whatsAppStudioRepository,
    private readonly provider: Pick<IDApiWhatsAppProvider, "deleteMessage"> = dApiWhatsAppProvider,
    private readonly broadcastEvent: typeof broadcastWhatsAppStudioEvent = broadcastWhatsAppStudioEvent,
    private readonly featureAccessService: IFeatureAccessService = new FeatureAccessService(new FeatureAccessRepository()),
  ) {}

  async execute(input: DeleteMessageInput): Promise<{ output: Output; status: number }> {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (accessFailure) return accessFailure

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

    const decision = checkDeleteWhatsAppMessage(message, {
      profileId: input.access.profileId,
      isMaster: input.access.isMaster === true,
      role: input.access.teamMember.role,
    })
    if (!decision.allowed) {
      return {
        output: new Output(false, [], ["Você não pode apagar esta mensagem"], null),
        status: 403,
      }
    }

    if (message.externalMessageId) {
      const connection = await this.repository.findConnectionByTeamId(input.access.teamId)
      if (!connection || !connection.isEnabled || connection.status !== "connected") {
        return {
          output: new Output(false, [], ["O WhatsApp do time precisa estar conectado para apagar"], null),
          status: 409,
        }
      }
      try {
        await this.provider.deleteMessage({
          sessionId: connection.sessionId,
          to: message.conversation.contactPhone,
          externalMessageId: message.externalMessageId,
          forEveryone: true,
        })
      } catch (error) {
        const reason = error instanceof Error ? error.message : "Erro desconhecido"
        return { output: new Output(false, [], [`Não foi possível apagar: ${reason}`], null), status: 502 }
      }
    }

    const now = input.now ?? new Date()
    await this.repository.markMessageDeleted(input.access.teamId, message.id, input.access.profileId, now)
    await this.broadcastEvent(input.access.teamId, {
      type: "message",
      conversationId: message.conversationId,
      direction: "outbound",
    }).catch(() => null)

    return {
      output: new Output(true, ["Mensagem apagada"], [], {
        messageId: message.id,
        deletedAt: now.toISOString(),
      }),
      status: 200,
    }
  }
}

export const deleteMessageUseCase = new DeleteMessageUseCase()
