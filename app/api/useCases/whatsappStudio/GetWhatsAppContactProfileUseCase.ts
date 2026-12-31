import { Output } from "@/lib/output"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import { dApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/DApiWhatsAppProvider"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { featureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import {
  ensureWhatsAppAddonAccess,
  requireVisibleConversation,
} from "./whatsappStudioUseCaseHelpers"

export class GetWhatsAppContactProfileUseCase {
  constructor(
    private readonly repository: IWhatsAppStudioRepository = whatsAppStudioRepository,
    private readonly provider: IDApiWhatsAppProvider = dApiWhatsAppProvider,
    private readonly featureAccess: IFeatureAccessService = featureAccessService,
  ) {}

  async execute(input: { access: TeamAccess; conversationId: string }) {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccess)
    if (accessFailure) return accessFailure

    const visible = await requireVisibleConversation(
      this.repository,
      input.access,
      input.conversationId,
    )
    if ("failure" in visible) return visible.failure

    const connection = await this.repository.findConnectionByTeamId(input.access.teamId)
    if (!connection || !connection.isEnabled || connection.status !== "connected") {
      return {
        output: new Output(false, [], ["O WhatsApp do time está desconectado ou desativado"], null),
        status: 409,
      }
    }

    try {
      const profile = await this.provider.getContactProfile({
        sessionId: connection.sessionId,
        phone: visible.conversation.contactPhone,
        force: true,
      })
      if (
        profile.avatar &&
        profile.avatar !== visible.conversation.contactAvatarUrl &&
        typeof this.repository.updateConversationAvatar === "function"
      ) {
        await this.repository
          .updateConversationAvatar(visible.conversation.id, profile.avatar)
          .catch(() => null)
      }
      return { output: new Output(true, [], [], profile), status: 200 }
    } catch {
      return {
        output: new Output(false, [], ["Não foi possível consultar o perfil no WhatsApp"], null),
        status: 502,
      }
    }
  }
}

export const getWhatsAppContactProfileUseCase = new GetWhatsAppContactProfileUseCase()
