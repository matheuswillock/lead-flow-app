import { Output } from "@/lib/output"
import { hasFullWhatsAppConversationVisibility } from "@/lib/whatsapp-studio/access"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"
import { findConversationFilterError } from "@/lib/whatsapp-studio/conversation-filters"
import {
  ensureWhatsAppAddonAccess,
  requireVisibleConversation,
  toConversationDto,
  type UseCaseFailure,
} from "./whatsappStudioUseCaseHelpers"

/**
 * Filtros opcionais: entre campos combinam por AND, dentro de cada campo por IN.
 * `responsibleIds`/`sdrIds`/`closerIds` aceitam `"none"` para conversas sem atribuição.
 */
export interface ListConversationsInput {
  access: TeamAccess
  search?: string
  leadId?: string
  tagIds?: string[]
  leadStatuses?: string[]
  responsibleIds?: string[]
  sdrIds?: string[]
  closerIds?: string[]
  cursor?: string
  limit?: number
}

export interface MarkConversationReadInput {
  access: TeamAccess
  conversationId: string
}

function defaultFeatureAccessService(): IFeatureAccessService {
  return new FeatureAccessService(new FeatureAccessRepository())
}

export class ListConversationsUseCase {
  constructor(
    private readonly repository: IWhatsAppStudioRepository = whatsAppStudioRepository,
    private readonly featureAccessService: IFeatureAccessService = defaultFeatureAccessService(),
  ) {}

  async listConversations(
    input: ListConversationsInput,
  ): Promise<{ output: Output; status: number }> {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (accessFailure) return accessFailure

    const filterError = findConversationFilterError(input)
    if (filterError) {
      return { output: new Output(false, [], [filterError], null), status: 400 }
    }

    const limit = Math.min(Math.max(input.limit ?? 30, 1), 100)
    const restrictToProfileId = hasFullWhatsAppConversationVisibility(input.access)
      ? null
      : input.access.profileId

    const { items, nextCursor } = await this.repository.listConversations({
      teamId: input.access.teamId,
      restrictToProfileId,
      search: input.search,
      leadId: input.leadId,
      tagIds: input.tagIds,
      leadStatuses: input.leadStatuses,
      responsibleIds: input.responsibleIds,
      sdrIds: input.sdrIds,
      closerIds: input.closerIds,
      cursor: input.cursor,
      limit,
    })

    return {
      output: new Output(true, [], [], {
        conversations: items.map((item) => toConversationDto(item, input.access)),
        nextCursor,
      }),
      status: 200,
    }
  }

  async markAsRead(input: MarkConversationReadInput): Promise<{ output: Output; status: number }> {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (accessFailure) return accessFailure

    const visible = await requireVisibleConversation(
      this.repository,
      input.access,
      input.conversationId,
    )
    if ("failure" in visible) return visible.failure as UseCaseFailure

    await this.repository.markConversationRead(visible.conversation.id)
    return {
      output: new Output(true, ["Conversa marcada como lida"], [], {
        conversationId: visible.conversation.id,
        unreadCount: 0,
      }),
      status: 200,
    }
  }
}

export const listConversationsUseCase = new ListConversationsUseCase()
