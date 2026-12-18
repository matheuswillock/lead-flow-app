import { Output } from "@/lib/output"
import { normalizePhone } from "@/lib/whatsapp/normalize-phone"
import { canViewWhatsAppConversation, isWhatsAppConversationUnowned } from "@/lib/whatsapp-studio/access"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type {
  ConversationSummaryRecord,
  IWhatsAppStudioRepository,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import type { IFeatureAccessService } from "@/app/api/services/featureAccess/IFeatureAccessService"
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import { dApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/DApiWhatsAppProvider"
import { SendMessageUseCase } from "./SendMessageUseCase"
import {
  ensureWhatsAppAddonAccess,
  resolveContactAvatarSafe,
  toConversationDto,
} from "./whatsappStudioUseCaseHelpers"

export interface StartOrGetConversationInput {
  access: TeamAccess
  leadId?: string | null
  phone?: string | null
  initialMessage?: string | null
}

function defaultFeatureAccessService(): IFeatureAccessService {
  return new FeatureAccessService(new FeatureAccessRepository())
}

export class StartOrGetConversationUseCase {
  private readonly sendMessageUseCase: SendMessageUseCase

  constructor(
    private readonly repository: IWhatsAppStudioRepository = whatsAppStudioRepository,
    private readonly provider: IDApiWhatsAppProvider = dApiWhatsAppProvider,
    private readonly featureAccessService: IFeatureAccessService = defaultFeatureAccessService(),
  ) {
    this.sendMessageUseCase = new SendMessageUseCase(repository, provider, featureAccessService)
  }

  async execute(input: StartOrGetConversationInput): Promise<{ output: Output; status: number }> {
    const accessFailure = await ensureWhatsAppAddonAccess(input.access, this.featureAccessService)
    if (accessFailure) return accessFailure

    const connection = await this.repository.findConnectionByTeamId(input.access.teamId)
    if (!connection) {
      return {
        output: new Output(
          false,
          [],
          ["Conecte o WhatsApp do time antes de iniciar uma conversa"],
          null,
        ),
        status: 409,
      }
    }

    const resolvedTarget = await this.resolveTarget(input.access.teamId, input.leadId, input.phone)
    if ("error" in resolvedTarget) {
      return resolvedTarget.error
    }

    const { normalizedPhone, lead } = resolvedTarget
    let conversation = await this.repository.findConversationByPhone(
      input.access.teamId,
      normalizedPhone,
    )

    if (conversation) {
      if (!canViewWhatsAppConversation(input.access, conversation)) {
        return {
          output: new Output(false, [], ["Sem permissão para acessar esta conversa"], null),
          status: 403,
        }
      }
      conversation = await this.syncLeadAndAvatarOnExisting(
        conversation,
        lead,
        connection.sessionId,
      )
    } else {
      const avatarUrl =
        connection.status === "connected"
          ? await resolveContactAvatarSafe(this.provider, connection.sessionId, normalizedPhone)
          : null

      conversation = await this.repository.createConversation({
        teamId: input.access.teamId,
        connectionId: connection.id,
        leadId: lead?.id ?? null,
        sdrProfileId: lead?.assignedTo ?? null,
        closerProfileId: lead?.closerId ?? null,
        contactPhone: normalizedPhone,
        contactName: lead?.name ?? null,
        contactAvatarUrl: avatarUrl,
      })
    }

    let initialMessageResult: unknown = null
    if (input.initialMessage && input.initialMessage.trim()) {
      const sent = await this.sendMessageUseCase.sendMessage({
        access: input.access,
        conversationId: conversation.id,
        type: "text",
        content: input.initialMessage.trim(),
      })
      if (!sent.output.isValid) {
        return sent
      }
      initialMessageResult = sent.output.result
      conversation =
        (await this.repository.findConversationById(input.access.teamId, conversation.id)) ??
        conversation
    }

    return {
      output: new Output(true, [], [], {
        conversation: toConversationDto(conversation, input.access),
        initialMessage: initialMessageResult,
      }),
      status: 200,
    }
  }

  private async resolveTarget(
    teamId: string,
    leadId?: string | null,
    rawPhone?: string | null,
  ): Promise<
    | {
        normalizedPhone: string
        lead: Awaited<ReturnType<IWhatsAppStudioRepository["findTeamLeadById"]>>
      }
    | { error: { output: Output; status: number } }
  > {
    if (leadId) {
      const lead = await this.repository.findTeamLeadById(teamId, leadId)
      if (!lead) {
        return {
          error: {
            output: new Output(false, [], ["Lead não encontrado neste time"], null),
            status: 404,
          },
        }
      }
      const phoneSource = rawPhone?.trim() || lead.phone || ""
      const normalizedPhone = normalizePhone(phoneSource)
      if (normalizedPhone.length < 10) {
        return {
          error: {
            output: new Output(false, [], ["Lead sem telefone válido para WhatsApp"], null),
            status: 400,
          },
        }
      }
      return { normalizedPhone, lead }
    }

    const normalizedPhone = normalizePhone(rawPhone ?? "")
    if (normalizedPhone.length < 10) {
      return {
        error: {
          output: new Output(false, [], ["Informe um telefone válido ou um lead"], null),
          status: 400,
        },
      }
    }

    const matchedLead = await this.repository.findUniqueLeadMatchByPhone(teamId, normalizedPhone)
    const lead = matchedLead
      ? await this.repository.findTeamLeadById(teamId, matchedLead.id)
      : null

    return { normalizedPhone, lead }
  }

  private async syncLeadAndAvatarOnExisting(
    conversation: ConversationSummaryRecord,
    lead: Awaited<ReturnType<IWhatsAppStudioRepository["findTeamLeadById"]>>,
    sessionId: string,
  ): Promise<ConversationSummaryRecord> {
    let avatarUrl: string | undefined
    if (!conversation.contactAvatarUrl) {
      const fetched = await resolveContactAvatarSafe(
        this.provider,
        sessionId,
        conversation.contactPhone,
      )
      if (fetched) avatarUrl = fetched
    }

    if (lead && !conversation.leadId) {
      const inheritOwner = isWhatsAppConversationUnowned(conversation)
      return this.repository.updateConversationLeadLink({
        conversationId: conversation.id,
        teamId: conversation.teamId,
        leadId: lead.id,
        ...(inheritOwner
          ? { sdrProfileId: lead.assignedTo, closerProfileId: lead.closerId }
          : {}),
        ...(avatarUrl ? { contactAvatarUrl: avatarUrl } : {}),
      })
    }

    if (avatarUrl) {
      await this.repository.updateConversationAvatar(conversation.id, avatarUrl)
      return { ...conversation, contactAvatarUrl: avatarUrl }
    }

    return conversation
  }
}

export const startOrGetConversationUseCase = new StartOrGetConversationUseCase()
