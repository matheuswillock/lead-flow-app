import { revalidateTag } from "next/cache"
import { cacheTags } from "@/lib/cache/cacheTags"
import { Output } from "@/lib/output"
import {
  hashDialerWebhookSecret,
  verifyConstantTimeToken,
  verifyDialerWebhookSecret,
} from "@/lib/dialer-provider/credential-cipher"
import {
  broadcastDialerEventToTargets,
  type DialerRealtimeEvent,
} from "@/lib/dialer-provider/realtime-broadcast"
import { dialerRepository } from "@/app/api/infra/data/repositories/dialer/DialerRepository"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import { dialerProviderRuntimeService } from "@/app/api/services/dialer/DialerProviderRuntimeService"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import type {
  IDialerWebhookUseCase,
  ProcessDialerWebhookQueueInput,
  ValidateDialerWebhookIngressInput,
} from "./IDialerWebhookUseCase"

type BroadcastFn = (event: DialerRealtimeEvent) => Promise<void>
type RevalidateFn = (tag: string) => void

export class DialerWebhookUseCase implements IDialerWebhookUseCase {
  constructor(
    private readonly repository: IDialerRepository = dialerRepository,
    private readonly runtime: IDialerProviderRuntimeService = dialerProviderRuntimeService,
    private readonly broadcast: BroadcastFn = broadcastDialerEventToTargets,
    private readonly revalidate: RevalidateFn = (tag) => revalidateTag(tag, "max"),
    private readonly env: Readonly<Record<string, string | undefined>> = process.env,
  ) {}

  async validateAndNormalizeIngress(input: ValidateDialerWebhookIngressInput): Promise<Output> {
    try {
      const providedSecret = input.webhookSecret.trim()
      if (!providedSecret) {
        return new Output(false, [], ["Segredo do webhook inválido."], null)
      }

      const secretHash = hashDialerWebhookSecret(providedSecret)
      let account = await this.repository.findActiveProviderAccountByWebhookSecretHash(secretHash)

      if (!account) {
        const fallbackSecret = this.env.DIALER_WEBHOOK_SECRET?.trim()
        if (fallbackSecret && verifyConstantTimeToken(providedSecret, fallbackSecret)) {
          const activeAccounts = await this.repository.listActiveProviderAccounts()
          account = activeAccounts[0] ?? null
        }
      } else if (
        !account.webhookSecretHash ||
        !verifyDialerWebhookSecret(providedSecret, account.webhookSecretHash)
      ) {
        account = null
      }

      if (!account) {
        return new Output(false, [], ["Assinatura do webhook não autorizada."], null)
      }

      const provider = this.runtime.getProvider(account.providerKey)
      const normalized = provider.normalizeWebhookPayload(input.rawPayload)
      if (!normalized) {
        return new Output(true, [], [], { ignored: true })
      }

      return new Output(true, [], [], {
        ignored: false,
        providerAccountId: account.id,
        providerKey: account.providerKey,
        event: normalized,
      })
    } catch (error) {
      console.error("[DialerWebhookUseCase.validateAndNormalizeIngress]", error)
      return new Output(false, [], ["Erro ao validar evento recebido da discadora."], null)
    }
  }

  async processWebhookEvent(input: ProcessDialerWebhookQueueInput): Promise<Output> {
    try {
      const { providerAccountId, event } = input
      let teamConfig = null
      let assignedProfileId: string | null = null

      if (event.externalCampaignId !== null) {
        teamConfig = await this.repository.findTeamConfigByExternalCampaignId(
          providerAccountId,
          event.externalCampaignId,
        )
      }

      if (event.externalAgentId !== null) {
        const seat = await this.repository.findSeatByExternalAgentId(
          providerAccountId,
          event.externalAgentId,
        )
        if (seat) {
          assignedProfileId = seat.assignedProfileId
          if (!teamConfig && seat.assignedTeamId) {
            teamConfig = await this.repository.findTeamConfigByTeamId(seat.assignedTeamId)
          }
        }
      }

      if (!teamConfig) {
        return new Output(true, [], [], { ignored: true, reason: "team_not_mapped" })
      }

      const matchedLead = event.phone
        ? await this.repository.findLeadByNormalizedPhoneInTeam(teamConfig.teamId, event.phone)
        : null

      const startedAt = new Date(event.startedAt)
      const safeStartedAt = Number.isNaN(startedAt.getTime()) ? new Date() : startedAt
      const endedAt = event.endedAt ? new Date(event.endedAt) : null
      const safeEndedAt = endedAt && !Number.isNaN(endedAt.getTime()) ? endedAt : null

      const callLog = await this.repository.upsertCallLogFromWebhook({
        teamId: teamConfig.teamId,
        leadId: matchedLead?.id ?? null,
        profileId: assignedProfileId,
        externalCallId: event.externalCallId,
        externalCallSid: event.externalCallSid,
        externalCampaignId: event.externalCampaignId,
        externalAgentId: event.externalAgentId,
        phone: event.phone,
        direction: event.direction,
        status: event.status,
        qualificationId: event.qualificationId,
        qualificationName: event.qualificationName,
        isDmc: event.isDmc,
        isConversion: event.isConversion,
        speakingSeconds: event.speakingSeconds,
        startedAt: safeStartedAt,
        endedAt: safeEndedAt,
      })

      if (
        event.event === "call-history-was-created" &&
        callLog.leadId &&
        !callLog.leadActivityId
      ) {
        const durationMinutes = Math.max(0, Math.round(event.speakingSeconds / 60))
        const body = event.qualificationName
          ? `Ligação registrada pela discadora (${event.qualificationName}).`
          : "Ligação registrada pela discadora."

        const activity = await this.repository.createCallLeadActivity({
          leadId: callLog.leadId,
          createdBy: assignedProfileId,
          outcome: event.qualificationName ?? event.status,
          durationMinutes,
          body,
          payload: {
            source: "dialer",
            externalCallSid: event.externalCallSid,
            speakingSeconds: event.speakingSeconds,
            isDmc: event.isDmc,
            isConversion: event.isConversion,
          },
        })
        await this.repository.attachLeadActivityToCallLog(callLog.id, activity.id)
        if (event.isConversion) {
          await this.repository.markLeadAsScheduledFromDialer(
            teamConfig.teamId,
            callLog.leadId,
            assignedProfileId,
          )
        }
        this.revalidate(cacheTags.leadActivities(callLog.leadId))
      }

      this.revalidate(cacheTags.teamPerformance(teamConfig.teamId))

      await this.broadcast({
        type:
          event.event === "call-history-was-created"
            ? "call_history_created"
            : "call_connected",
        teamId: teamConfig.teamId,
        externalAgentId: event.externalAgentId,
        externalCallSid: event.externalCallSid,
        externalCampaignId: event.externalCampaignId,
        webhookEvent: event.event,
        occurredAt: safeStartedAt.toISOString(),
      })

      return new Output(true, ["Evento da discadora processado com sucesso."], [], {
        ignored: false,
        callLogId: callLog.id,
        teamId: teamConfig.teamId,
      })
    } catch (error) {
      console.error("[DialerWebhookUseCase.processWebhookEvent]", error)
      return new Output(false, [], ["Erro ao processar evento da discadora."], null)
    }
  }
}

export const dialerWebhookUseCase = new DialerWebhookUseCase()
