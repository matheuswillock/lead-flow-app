import { Output } from "@/lib/output"
import {
  canAssignWhatsAppConversation,
  hasFullWhatsAppConversationVisibility,
  resolveOperatorSelfAssignTarget,
} from "@/lib/whatsapp-studio/access"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type {
  IWhatsAppStudioRepository,
  LeadOwnersPatch,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context"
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
  /** Responsável: qualquer membro do time. Só quem tem visão total pode definir. */
  responsibleProfileId?: string | null
}

function defaultFeatureAccessService(): IFeatureAccessService {
  return new FeatureAccessService(new FeatureAccessRepository())
}

/**
 * SDR da conversa é o Responsável do lead (`assignedTo`) e CLOSER é `closerId`.
 * O Responsável da conversa não entra aqui. Sem lead vinculado, não há o que gravar.
 */
function leadOwnersFromAssignment(
  leadId: string | null,
  target: { sdrProfileId?: string | null; closerProfileId?: string | null },
  audit: LeadAuditContext,
): LeadOwnersPatch | undefined {
  if (!leadId) return undefined
  const patch: LeadOwnersPatch = {
    leadId,
    ...(target.sdrProfileId !== undefined ? { assignedTo: target.sdrProfileId } : {}),
    ...(target.closerProfileId !== undefined ? { closerId: target.closerProfileId } : {}),
    audit,
  }
  return patch.assignedTo === undefined && patch.closerId === undefined ? undefined : patch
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

    // Responsável: só master ou manager (backoffice tem visão total, mas não define responsável).
    const canSetResponsible = input.access.isMaster === true || input.access.teamMember.role === "manager"
    if (!canSetResponsible && input.responsibleProfileId !== undefined) {
      return {
        output: new Output(false, [], ["Só gestores podem definir o responsável da conversa"], null),
        status: 403,
      }
    }

    const targetAssignment =
      !isPrivileged &&
      input.sdrProfileId === undefined &&
      input.closerProfileId === undefined
        ? resolveOperatorSelfAssignTarget(input.access)
        : {
            sdrProfileId: input.sdrProfileId,
            closerProfileId: input.closerProfileId,
          }

    if (!isPrivileged && !targetAssignment.sdrProfileId && !targetAssignment.closerProfileId) {
      return {
        output: new Output(
          false,
          [],
          ["Para assumir a conversa você precisa ter a função SDR ou Closer"],
          null,
        ),
        status: 403,
      }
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

    {
      // Vale para todos, inclusive o operador que assume: SDR exige a função SDR e CLOSER a função
      // CLOSER (SDR também vira o Responsável do lead). O Responsável da conversa só exige ser do time.
      const targets = [
        { profileId: targetAssignment.sdrProfileId, requiredFunction: "SDR" },
        { profileId: targetAssignment.closerProfileId, requiredFunction: "CLOSER" },
        { profileId: input.responsibleProfileId, requiredFunction: null },
      ] as const
      for (const { profileId, requiredFunction } of targets) {
        if (!profileId) continue
        const functions = await this.repository.findTeamMemberFunctions(
          input.access.teamId,
          profileId,
        )
        if (!functions) {
          return {
            output: new Output(false, [], ["O responsável selecionado não pertence a este time"], null),
            status: 400,
          }
        }
        if (requiredFunction && !functions.includes(requiredFunction)) {
          return {
            output: new Output(
              false,
              [],
              [
                `O responsável selecionado não tem a função ${requiredFunction}. Defina a função no cadastro do usuário.`,
              ],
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
      responsibleProfileId: input.responsibleProfileId,
      leadOwners: leadOwnersFromAssignment(conversation.leadId, targetAssignment, {
        actorProfileId: input.access.profileId,
        source: "app",
      }),
    })

    return {
      output: new Output(true, ["Atribuição da conversa atualizada"], [], toConversationDto(updated, input.access)),
      status: 200,
    }
  }
}

export const assignConversationUseCase = new AssignConversationUseCase()
