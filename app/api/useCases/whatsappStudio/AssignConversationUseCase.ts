import { Output } from "@/lib/output"
import {
  canAssignWhatsAppConversation,
  hasFullWhatsAppConversationVisibility,
  resolveOperatorSelfAssignTarget,
} from "@/lib/whatsapp-studio/access"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"
import {
  ensureWhatsAppAddonAccess,
  requireVisibleConversation,
  toConversationDto,
  type UseCaseFailure,
} from "./whatsappStudioUseCaseHelpers"

export interface AssignConversationInput {
  access: TeamAccess
  conversationId: string
  sdrProfileId?: string | null
  closerProfileId?: string | null
}

function defaultFeatureAccessService(): IFeatureAccessService {
  return new FeatureAccessService(new FeatureAccessRepository())
}

export class AssignConversationUseCase {
  constructor(
    private readonly repository: IWhatsAppStudioRepository = whatsAppStudioRepository,
    private readonly featureAccessService: IFeatureAccessService = defaultFeatureAccessService(),
  ) {}

  async execute(input: AssignConversationInput): Promise<{ output: Output; status: number }> {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (accessFailure) return accessFailure

    const visible = await requireVisibleConversation(
      this.repository,
      input.access,
      input.conversationId,
    )
    if ("failure" in visible) return visible.failure as UseCaseFailure

    const { conversation } = visible
    const isPrivileged = hasFullWhatsAppConversationVisibility(input.access)

    const targetAssignment =
      !isPrivileged &&
      input.sdrProfileId === undefined &&
      input.closerProfileId === undefined
        ? resolveOperatorSelfAssignTarget(input.access)
        : {
            sdrProfileId: input.sdrProfileId,
            closerProfileId: input.closerProfileId,
          }

    if (!canAssignWhatsAppConversation(input.access, conversation, targetAssignment)) {
      return {
        output: new Output(
          false,
          [],
          ["Você só pode assumir conversas sem dono para si mesmo"],
          null,
        ),
        status: 403,
      }
    }

    if (isPrivileged) {
      for (const profileId of [targetAssignment.sdrProfileId, targetAssignment.closerProfileId]) {
        if (!profileId) continue
        const isOperator = await this.repository.isTeamOperator(input.access.teamId, profileId)
        if (!isOperator) {
          return {
            output: new Output(
              false,
              [],
              ["O responsável selecionado não é um Operator ativo deste time"],
              null,
            ),
            status: 400,
          }
        }
      }
    }

    const updated = await this.repository.updateConversationAssignment({
      conversationId: conversation.id,
      sdrProfileId: targetAssignment.sdrProfileId,
      closerProfileId: targetAssignment.closerProfileId,
    })

    return {
      output: new Output(true, ["Atribuição da conversa atualizada"], [], toConversationDto(updated)),
      status: 200,
    }
  }
}

export const assignConversationUseCase = new AssignConversationUseCase()
