import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerRepository } from "@/app/api/infra/data/repositories/dialer/DialerRepository"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import { dialerProviderRuntimeService } from "@/app/api/services/dialer/DialerProviderRuntimeService"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import { dialerTenantScopeGuard } from "@/app/api/services/dialer/DialerTenantScopeGuard"
import type { IDialerTenantScopeGuard } from "@/app/api/services/dialer/IDialerTenantScopeGuard"
import { teamHasProductFeature } from "@/lib/billing/team-has-product-feature"
import type { DialerAgentProxyRequest } from "@/lib/dialer-provider/contracts"
import {
  DialerProviderError,
  sanitizeDialerErrorMessage,
} from "@/lib/dialer-provider/error-sanitizer"
import { validateDialerProxyRequest } from "@/lib/dialer-provider/proxy-allowlist"
import { getDialerAgentChannelTopic } from "@/lib/dialer-provider/realtime-topic"
import { Output } from "@/lib/output"
import type {
  DialLeadInput,
  IDialerOperatorUseCase,
  SyncDialerQualificationInput,
  UpsertDialerLeadInput,
} from "./IDialerOperatorUseCase"

type HasFeatureFn = (teamId: string) => Promise<boolean>

function canManageDialerCampaigns(access: TeamAccess): boolean {
  return (
    access.isMaster ||
    access.teamMember.role === "manager" ||
    access.teamMember.role === "backoffice"
  )
}

function normalizeDialDigits(rawPhone: string): string {
  const trimmed = rawPhone.trim()
  const digits = trimmed.replace(/\D/g, "")
  if (trimmed.startsWith("+")) {
    return digits
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`
  }
  return digits
}

function extractError(error: unknown, fallback: string): string {
  if (error instanceof DialerProviderError) {
    return error.publicMessage
  }
  return sanitizeDialerErrorMessage(error instanceof Error ? error.message : null) || fallback
}

export class DialerOperatorUseCase implements IDialerOperatorUseCase {
  constructor(
    private readonly repository: IDialerRepository = dialerRepository,
    private readonly runtime: IDialerProviderRuntimeService = dialerProviderRuntimeService,
    private readonly scopeGuard: IDialerTenantScopeGuard = dialerTenantScopeGuard,
    private readonly hasFeature: HasFeatureFn = (teamId) =>
      teamHasProductFeature(teamId, "discador", "discador"),
  ) {}

  private async resolveContext(access: TeamAccess) {
    const [config, seat, hasFeatureAccess] = await Promise.all([
      this.repository.findTeamConfigByTeamId(access.teamId),
      this.repository.findAssignedSeatByProfile(access.teamId, access.profileId),
      this.hasFeature(access.teamId),
    ])

    const gate = this.scopeGuard.assertTeamEnabled({ config, hasFeatureAccess })
    if (!gate.allowed || !config) {
      return { ok: false as const, message: gate.reason ?? "Discadora indisponível para este time." }
    }

    const seatCheck = this.scopeGuard.assertSeatBelongsToOperator(
      seat,
      access.teamId,
      access.profileId,
    )
    if (!seatCheck.allowed || !seat) {
      return { ok: false as const, message: seatCheck.reason ?? "Nenhum ramal ativo vinculado." }
    }

    const account = await this.repository.findProviderAccountById(config.providerAccountId)
    if (!account || !account.isActive) {
      return { ok: false as const, message: "Conta da discadora inativa ou não configurada." }
    }

    const provider = this.runtime.getProvider(account.providerKey)
    const teamCredentials = this.runtime.buildTeamRuntimeCredentials(account, config)
    return {
      ok: true as const,
      config,
      seat,
      account,
      provider,
      teamCredentials,
    }
  }

  async getSession(access: TeamAccess): Promise<Output> {
    try {
      const ctx = await this.resolveContext(access)
      if (!ctx.ok) {
        return new Output(true, [], [], {
          enabled: false,
          reason: ctx.message,
          canSelectCampaign: canManageDialerCampaigns(access),
        })
      }

      const [allCampaigns, status, qualifications] = await Promise.all([
        ctx.provider.listCampaigns(ctx.teamCredentials),
        ctx.provider.getAgentStatus(
          ctx.teamCredentials,
          ctx.seat.externalAgentId,
          "OPERATOR_CRITICAL",
        ),
        ctx.provider.listQualifications(ctx.teamCredentials).catch(() => []),
      ])

      const allowedCampaigns = allCampaigns.filter((campaign) =>
        ctx.config.externalCampaignIds.includes(campaign.id),
      )

      let sipConfig = null
      if (ctx.seat.telephonyId && ctx.seat.encryptedExtensionPassword) {
        const extensionPassword = this.runtime.decryptSecret(
          ctx.seat.encryptedExtensionPassword,
          ctx.seat.encryptionKeyId,
        )
        sipConfig = ctx.provider.buildSipRegistrationConfig({
          sipDomain: ctx.account.sipDomain,
          sipWssUrl: ctx.account.sipWssUrl,
          telephonyId: ctx.seat.telephonyId,
          extensionNumber: ctx.seat.extensionNumber ?? ctx.seat.telephonyId,
          extensionPassword,
        })
      }

      return new Output(true, [], [], {
        enabled: true,
        canSelectCampaign: canManageDialerCampaigns(access),
        seat: {
          id: ctx.seat.id,
          externalAgentId: ctx.seat.externalAgentId,
          extensionNumber: ctx.seat.extensionNumber,
          telephonyId: ctx.seat.telephonyId,
        },
        sipConfig,
        realtimeTopic: getDialerAgentChannelTopic(access.teamId, ctx.seat.externalAgentId),
        campaigns: allowedCampaigns,
        qualifications,
        status,
      })
    } catch (error) {
      console.error("[DialerOperatorUseCase.getSession]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Erro ao iniciar sessão da discadora.")],
        null,
      )
    }
  }

  async getStatus(access: TeamAccess): Promise<Output> {
    try {
      const ctx = await this.resolveContext(access)
      if (!ctx.ok) {
        return new Output(false, [], [ctx.message], null)
      }

      const status = await ctx.provider.getAgentStatus(
        ctx.teamCredentials,
        ctx.seat.externalAgentId,
        "OPERATOR_CRITICAL",
      )
      return new Output(true, [], [], status)
    } catch (error) {
      console.error("[DialerOperatorUseCase.getStatus]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Erro ao consultar estado do operador na discadora.")],
        null,
      )
    }
  }

  async proxyAction(access: TeamAccess, request: DialerAgentProxyRequest): Promise<Output> {
    try {
      const validated = validateDialerProxyRequest(request)
      if (!validated.ok) {
        return new Output(false, [], [validated.error], null)
      }

      const ctx = await this.resolveContext(access)
      if (!ctx.ok) {
        return new Output(false, [], [ctx.message], null)
      }

      if (validated.request.path === "agent/login") {
        const campaignId = Number(validated.request.body?.campaign ?? 0)
        const campaignCheck = this.scopeGuard.assertCampaignAllowed(ctx.config, campaignId)
        if (!campaignCheck.allowed) {
          return new Output(false, [], [campaignCheck.reason ?? "Campanha não autorizada."], null)
        }

        if (!canManageDialerCampaigns(access)) {
          const current = await ctx.provider.getAgentStatus(
            ctx.teamCredentials,
            ctx.seat.externalAgentId,
            "OPERATOR_CRITICAL",
          )
          if (current.campaignId !== null && current.campaignId !== campaignId) {
            return new Output(
              false,
              [],
              ["Apenas gestores ou o master podem trocar a campanha da discadora."],
              null,
            )
          }
        }
      }

      const result = await ctx.provider.executeAgentAction({
        credentials: ctx.teamCredentials,
        externalAgentId: ctx.seat.externalAgentId,
        request: validated.request,
        tier: "OPERATOR_CRITICAL",
      })

      return new Output(true, [], [], result ?? { ok: true })
    } catch (error) {
      console.error("[DialerOperatorUseCase.proxyAction]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Erro ao executar comando na discadora.")],
        null,
      )
    }
  }

  async dialLead(access: TeamAccess, input: DialLeadInput): Promise<Output> {
    try {
      const ctx = await this.resolveContext(access)
      if (!ctx.ok) {
        return new Output(false, [], [ctx.message], null)
      }

      const lead = await this.repository.findLeadByIdInTeam(access.teamId, input.leadId)
      if (!lead) {
        return new Output(false, [], ["Lead não encontrado neste time."], null)
      }

      const rawPhone = lead.phoneE164 ?? lead.phone ?? ""
      const phoneDigits = normalizeDialDigits(rawPhone)
      if (phoneDigits.length < 10) {
        return new Output(
          false,
          [],
          ["Este lead não possui telefone válido para discagem."],
          null,
        )
      }

      const status = await ctx.provider.getAgentStatus(
        ctx.teamCredentials,
        ctx.seat.externalAgentId,
        "OPERATOR_CRITICAL",
      )

      if (status.state === "on_call" || status.state === "acw") {
        return new Output(
          false,
          [],
          ["Finalize ou qualifique a ligação atual antes de iniciar uma nova."],
          null,
        )
      }

      if (status.state === "work_break") {
        return new Output(
          false,
          [],
          ["Saia da pausa na discadora antes de realizar uma ligação."],
          null,
        )
      }

      let targetCampaignId = status.campaignId
      if (status.state === "offline" || targetCampaignId === null) {
        const allCampaigns = await ctx.provider.listCampaigns(ctx.teamCredentials)
        const manualCampaign = allCampaigns.find(
          (campaign) =>
            ctx.config.externalCampaignIds.includes(campaign.id) &&
            !campaign.paused &&
            campaign.allowsManual,
        )

        if (!manualCampaign) {
          return new Output(
            false,
            [],
            ["Nenhuma campanha ativa com modo manual está disponível para este time."],
            null,
          )
        }

        targetCampaignId = manualCampaign.id
        await ctx.provider.executeAgentAction({
          credentials: ctx.teamCredentials,
          externalAgentId: ctx.seat.externalAgentId,
          request: {
            method: "POST",
            path: "agent/login",
            body: { campaign: targetCampaignId, mode: "manual" },
          },
          tier: "OPERATOR_CRITICAL",
        })
      }

      if (status.state !== "manual") {
        await ctx.provider.executeAgentAction({
          credentials: ctx.teamCredentials,
          externalAgentId: ctx.seat.externalAgentId,
          request: {
            method: "POST",
            path: "agent/manual_call/enter",
          },
          tier: "OPERATOR_CRITICAL",
        })
      }

      const dialResult = await ctx.provider.executeAgentAction({
        credentials: ctx.teamCredentials,
        externalAgentId: ctx.seat.externalAgentId,
        request: {
          method: "POST",
          path: "agent/manual_call/dial",
          body: { phone: phoneDigits },
        },
        tier: "OPERATOR_CRITICAL",
      })

      await this.repository.createAuditLog({
        providerAccountId: ctx.account.id,
        teamId: access.teamId,
        actorProfileId: access.profileId,
        targetProfileId: access.profileId,
        seatId: ctx.seat.id,
        action: "OPERATOR_CLICK_TO_CALL",
        metadata: {
          leadId: lead.id,
          campaignId: targetCampaignId,
          keepManualModeOnFinish: true,
        },
      })

      return new Output(true, ["Ligação iniciada em modo manual."], [], {
        leadId: lead.id,
        leadName: lead.name,
        phone: phoneDigits,
        campaignId: targetCampaignId,
        keepManualModeOnFinish: true,
        dialResult,
      })
    } catch (error) {
      console.error("[DialerOperatorUseCase.dialLead]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Erro ao iniciar ligação para o lead.")],
        null,
      )
    }
  }

  async findLeadByPhone(access: TeamAccess, phone: string): Promise<Output> {
    try {
      const digits = phone.replace(/\D/g, "")
      if (digits.length < 8) {
        return new Output(true, [], [], null)
      }
      const lead = await this.repository.findLeadDetailByNormalizedPhoneInTeam(
        access.teamId,
        digits,
      )
      return new Output(true, [], [], lead)
    } catch (error) {
      console.error("[DialerOperatorUseCase.findLeadByPhone]", error)
      return new Output(false, [], ["Erro ao buscar ficha do lead."], null)
    }
  }

  async upsertLead(access: TeamAccess, input: UpsertDialerLeadInput): Promise<Output> {
    try {
      if (!input.name.trim() || !input.phone.trim()) {
        return new Output(false, [], ["Nome e telefone do lead são obrigatórios."], null)
      }
      const saved = await this.repository.upsertLeadFromDialer({
        teamId: access.teamId,
        managerId: access.managerId,
        profileId: access.profileId,
        leadId: input.leadId,
        name: input.name,
        phone: input.phone,
        email: input.email,
        notes: input.notes,
      })
      return new Output(true, ["Ficha do lead salva com sucesso."], [], saved)
    } catch (error) {
      console.error("[DialerOperatorUseCase.upsertLead]", error)
      return new Output(false, [], ["Erro ao salvar ficha do lead."], null)
    }
  }

  async getRecordingAccess(access: TeamAccess, callIdOrSid: string): Promise<Output> {
    try {
      const ctx = await this.resolveContext(access)
      if (!ctx.ok) {
        return new Output(false, [], [ctx.message], null)
      }
      const trimmed = callIdOrSid.trim()
      if (!trimmed) {
        return new Output(false, [], ["Identificador de ligação inválido."], null)
      }
      const recording = await ctx.provider.getRecordingUrl(ctx.teamCredentials, trimmed)
      return new Output(true, [], [], recording)
    } catch (error) {
      console.error("[DialerOperatorUseCase.getRecordingAccess]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Gravação indisponível para esta ligação.")],
        null,
      )
    }
  }

  async syncQualificationToLead(
    access: TeamAccess,
    input: SyncDialerQualificationInput,
  ): Promise<Output> {
    try {
      const requestedLeadId = input.leadId?.trim() || null
      let targetLeadId: string | null = null

      if (requestedLeadId) {
        const ownedLead = await this.repository.findLeadByIdInTeam(access.teamId, requestedLeadId)
        if (!ownedLead) {
          return new Output(false, [], ["Lead não encontrado no time ativo."], null)
        }
        targetLeadId = ownedLead.id
      } else if (input.phone) {
        const digits = input.phone.replace(/\D/g, "")
        if (digits.length >= 8) {
          const found = await this.repository.findLeadByNormalizedPhoneInTeam(
            access.teamId,
            digits,
          )
          targetLeadId = found?.id ?? null
        }
      }

      if (!targetLeadId) {
        return new Output(true, [], [], { synced: false })
      }

      const qualLabel = input.qualificationName?.trim() || "Ligação qualificada"
      const bodyParts = [`Ligação qualificada na discadora: ${qualLabel}.`]
      if (input.note?.trim()) {
        bodyParts.push(`Observação: ${input.note.trim()}`)
      }

      await this.repository.createCallLeadActivity({
        leadId: targetLeadId,
        createdBy: access.profileId,
        outcome: qualLabel,
        durationMinutes: 0,
        body: bodyParts.join(" "),
        payload: {
          source: "dialer_operator",
          callId: input.callId ?? null,
          isConversion: Boolean(input.isConversion),
          scheduleAt: input.scheduleAt ?? null,
        },
      })

      if (input.isConversion || Boolean(input.scheduleAt?.trim())) {
        const parsedDate = input.scheduleAt ? new Date(input.scheduleAt) : null
        const meetingDate =
          parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null
        await this.repository.markLeadAsScheduledFromDialer(
          access.teamId,
          targetLeadId,
          access.profileId,
          meetingDate,
        )
      }

      return new Output(true, [], [], { synced: true, leadId: targetLeadId })
    } catch (error) {
      console.error("[DialerOperatorUseCase.syncQualificationToLead]", error)
      return new Output(false, [], ["Erro ao registrar atividade no lead."], null)
    }
  }
}

export const dialerOperatorUseCase = new DialerOperatorUseCase()
