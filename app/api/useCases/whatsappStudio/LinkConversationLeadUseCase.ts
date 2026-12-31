import { Output } from "@/lib/output"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import { dApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/DApiWhatsAppProvider"
import { hasLeadAccess } from "@/app/api/v1/utils/teamAccess"
import {
  ensureWhatsAppAddonAccess,
  requireVisibleConversation,
  resolveContactAvatarSafe,
  toConversationDto,
  type UseCaseFailure,
} from "./whatsappStudioUseCaseHelpers"

export interface LinkConversationLeadInput {
  access: TeamAccess
  conversationId: string
  /** `null` remove todos os vínculos da conversa. */
  leadId: string | null
  /** `link` acrescenta o lead (sem trocar o principal); `unlink` remove só este lead. */
  action?: "link" | "unlink"
}

function canManageLeadLinks(access: TeamAccess): boolean {
  return access.isMaster || Boolean(hasLeadAccess(access.teamMember))
}

function defaultFeatureAccessService(): IFeatureAccessService {
  return new FeatureAccessService(new FeatureAccessRepository())
}

export class LinkConversationLeadUseCase {
  constructor(
    private readonly repository: IWhatsAppStudioRepository = whatsAppStudioRepository,
    private readonly provider: IDApiWhatsAppProvider = dApiWhatsAppProvider,
    private readonly featureAccessService: IFeatureAccessService = defaultFeatureAccessService(),
  ) {}

  async execute(input: LinkConversationLeadInput): Promise<{ output: Output; status: number }> {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (accessFailure) return accessFailure

    const visible = await requireVisibleConversation(
      this.repository,
      input.access,
      input.conversationId,
    )
    if ("failure" in visible) return visible.failure as UseCaseFailure

    const { conversation } = visible
    const teamId = input.access.teamId

    // Remover vínculos (um ou todos) exige acesso a leads.
    const removesLinks = input.leadId === null || input.action === "unlink"
    if (removesLinks && !canManageLeadLinks(input.access)) {
      return {
        output: new Output(false, [], ["Sem permissão para desvincular leads"], null),
        status: 403,
      }
    }

    if (input.leadId === null) {
      const updated = await this.repository.updateConversationLeadLink({
        conversationId: conversation.id,
        teamId,
        leadId: null,
      })
      return {
        output: new Output(true, ["Leads desvinculados da conversa"], [], toConversationDto(updated, input.access)),
        status: 200,
      }
    }

    const isLinked = conversation.leadLinks.some(({ lead }) => lead.id === input.leadId)

    if (input.action === "unlink") {
      if (!isLinked) {
        return {
          output: new Output(false, [], ["Lead não está vinculado a esta conversa"], null),
          status: 404,
        }
      }
      const updated = await this.repository.unlinkConversationLead({
        conversationId: conversation.id,
        leadId: input.leadId,
      })
      return {
        output: new Output(true, ["Lead desvinculado da conversa"], [], toConversationDto(updated, input.access)),
        status: 200,
      }
    }

    if (isLinked) {
      return {
        output: new Output(true, ["Lead já vinculado à conversa"], [], toConversationDto(conversation, input.access)),
        status: 200,
      }
    }

    const lead = await this.repository.findTeamLeadById(teamId, input.leadId)
    if (!lead) {
      return {
        output: new Output(false, [], ["Lead não encontrado neste time"], null),
        status: 404,
      }
    }

    // Já existe lead principal: o novo vínculo só acrescenta, sem mudar donos nem foto.
    if (conversation.leadId !== null) {
      const updated = await this.repository.addConversationLeadLink({
        conversationId: conversation.id,
        teamId,
        leadId: lead.id,
      })
      return {
        output: new Output(true, ["Lead vinculado à conversa"], [], toConversationDto(updated, input.access)),
        status: 200,
      }
    }

    let avatarUrl: string | undefined
    if (!conversation.contactAvatarUrl) {
      const connection = await this.repository.findConnectionByTeamId(teamId)
      if (connection && connection.status === "connected") {
        const fetched = await resolveContactAvatarSafe(
          this.provider,
          connection.sessionId,
          conversation.contactPhone,
        )
        if (fetched) avatarUrl = fetched
      }
    }

    // Depois de atrelar, chat e lead ficam com os mesmos donos: o lead com dono
    // passa para a conversa; sem dono no lead, o lead recebe os da conversa.
    const leadHasOwner = Boolean(lead.assignedTo || lead.closerId)
    const conversationHasOwner = Boolean(conversation.sdrProfileId || conversation.closerProfileId)
    const ownersFromLead = leadHasOwner
      ? { sdrProfileId: lead.assignedTo, closerProfileId: lead.closerId }
      : {}
    const leadOwners =
      !leadHasOwner && conversationHasOwner
        ? {
            leadId: lead.id,
            assignedTo: conversation.sdrProfileId,
            closerId: conversation.closerProfileId,
            audit: { actorProfileId: input.access.profileId, source: "app" as const },
          }
        : undefined

    const updated = await this.repository.updateConversationLeadLink({
      conversationId: conversation.id,
      teamId,
      leadId: lead.id,
      ...ownersFromLead,
      ...(leadOwners ? { leadOwners } : {}),
      ...(avatarUrl ? { contactAvatarUrl: avatarUrl } : {}),
    })

    return {
      output: new Output(true, ["Lead vinculado à conversa"], [], toConversationDto(updated, input.access)),
      status: 200,
    }
  }
}

export const linkConversationLeadUseCase = new LinkConversationLeadUseCase()
