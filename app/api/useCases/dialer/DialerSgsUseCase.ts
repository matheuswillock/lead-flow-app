import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerRepository } from "@/app/api/infra/data/repositories/dialer/DialerRepository"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import { dialerProviderRuntimeService } from "@/app/api/services/dialer/DialerProviderRuntimeService"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import { dialerRadarEvaluatorService } from "@/app/api/services/dialer/DialerRadarEvaluatorService"
import type { IDialerRadarEvaluatorService } from "@/app/api/services/dialer/IDialerRadarEvaluatorService"
import { dialerTenantScopeGuard } from "@/app/api/services/dialer/DialerTenantScopeGuard"
import type { IDialerTenantScopeGuard } from "@/app/api/services/dialer/IDialerTenantScopeGuard"
import { teamHasProductFeature } from "@/lib/billing/team-has-product-feature"
import {
  DialerProviderError,
  sanitizeDialerErrorMessage,
} from "@/lib/dialer-provider/error-sanitizer"
import { getDialerTeamLiveChannelTopic } from "@/lib/dialer-provider/realtime-topic"
import { Output } from "@/lib/output"
import type {
  DialerCreateCampaignInput,
  DialerUpdateCampaignInput,
} from "@/lib/dialer-provider/contracts"
import type {
  DialerSgsCallsFilterInput,
  DialerSgsPeriodInput,
  IDialerSgsUseCase,
} from "./IDialerSgsUseCase"

type HasFeatureFn = (teamId: string) => Promise<boolean>

function isManagerOrMaster(access: TeamAccess): boolean {
  return (
    access.isMaster ||
    access.teamMember.role === "manager" ||
    access.teamMember.role === "backoffice"
  )
}

function resolveDateRange(period: DialerSgsPeriodInput): {
  from: Date
  to: Date
  days: number
} {
  const now = new Date()
  const defaultFrom = new Date(now)
  defaultFrom.setHours(0, 0, 0, 0)

  const parsedFrom = period.from ? new Date(period.from) : defaultFrom
  const parsedTo = period.to ? new Date(period.to) : now

  const from = Number.isNaN(parsedFrom.getTime()) ? defaultFrom : parsedFrom
  const to = Number.isNaN(parsedTo.getTime()) ? now : parsedTo
  const diffMs = Math.max(1, to.getTime() - from.getTime())
  const days = Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)))

  return { from, to, days }
}

function extractError(error: unknown, fallback: string): string {
  if (error instanceof DialerProviderError) {
    return error.publicMessage
  }
  return sanitizeDialerErrorMessage(error instanceof Error ? error.message : null) || fallback
}

export class DialerSgsUseCase implements IDialerSgsUseCase {
  constructor(
    private readonly repository: IDialerRepository = dialerRepository,
    private readonly runtime: IDialerProviderRuntimeService = dialerProviderRuntimeService,
    private readonly scopeGuard: IDialerTenantScopeGuard = dialerTenantScopeGuard,
    private readonly radarEvaluator: IDialerRadarEvaluatorService = dialerRadarEvaluatorService,
    private readonly hasFeature: HasFeatureFn = (teamId) =>
      teamHasProductFeature(teamId, "discador", "discador"),
  ) {}

  private async resolveManagerContext(access: TeamAccess) {
    if (!isManagerOrMaster(access)) {
      return {
        ok: false as const,
        message: "Apenas gestores ou o master do time podem acessar o painel de gestão da discadora.",
      }
    }

    const [config, hasFeatureAccess] = await Promise.all([
      this.repository.findTeamConfigByTeamId(access.teamId),
      this.hasFeature(access.teamId),
    ])

    const gate = this.scopeGuard.assertTeamEnabled({ config, hasFeatureAccess })
    if (!gate.allowed || !config) {
      return { ok: false as const, message: gate.reason ?? "Discadora indisponível para este time." }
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
      account,
      provider,
      teamCredentials,
    }
  }

  async getOverview(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const { from, to } = resolveDateRange(period)
      const [stats, seats] = await Promise.all([
        this.repository.getTeamCallOverviewStats(access.teamId, from, to),
        this.repository.listSeats({ teamId: access.teamId, status: "ASSIGNED" }),
      ])

      const connectionRatePct =
        stats.totalCalls > 0 ? Math.round((stats.connectedCalls / stats.totalCalls) * 100) : 0
      const dmcRatePct =
        stats.totalCalls > 0 ? Math.round((stats.dmcCalls / stats.totalCalls) * 100) : 0
      const avgSpeakingSeconds =
        stats.connectedCalls > 0
          ? Math.round(stats.totalSpeakingSeconds / stats.connectedCalls)
          : 0

      return new Output(true, [], [], {
        from: from.toISOString(),
        to: to.toISOString(),
        assignedSeatsCount: seats.length,
        totalCalls: stats.totalCalls,
        connectedCalls: stats.connectedCalls,
        dmcCalls: stats.dmcCalls,
        conversionCalls: stats.conversionCalls,
        totalSpeakingSeconds: stats.totalSpeakingSeconds,
        avgSpeakingSeconds,
        connectionRatePct,
        dmcRatePct,
        byQualification: stats.byQualification,
      })
    } catch (error) {
      console.error("[DialerSgsUseCase.getOverview]", error)
      return new Output(false, [], ["Erro ao carregar visão geral da discadora."], null)
    }
  }

  async getLive(access: TeamAccess): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const startOfToday = new Date()
      startOfToday.setHours(0, 0, 0, 0)
      const [seats, liveAgents, campaigns, todayMetrics] = await Promise.all([
        this.repository.listSeats({ teamId: access.teamId, status: "ASSIGNED" }),
        ctx.provider.listLiveAgents(ctx.teamCredentials).catch(() => []),
        ctx.provider.listCampaigns(ctx.teamCredentials).catch(() => []),
        this.repository.listAgentMetricsFromCallLogs(access.teamId, startOfToday, new Date()),
      ])

      const metricsByAgent = new Map(todayMetrics.map((m) => [m.externalAgentId, m]))
      const allowedCampaignIds = new Set(ctx.config.externalCampaignIds)
      const campaignNames = new Map(
        campaigns
          .filter((c) => allowedCampaignIds.has(c.id))
          .map((c) => [c.id, c.name]),
      )

      const liveByAgentId = new Map(
        liveAgents.map((agent) => [agent.externalAgentId, agent]),
      )

      const agents = seats.map((seat) => {
        const live = liveByAgentId.get(seat.externalAgentId)
        const campaignId =
          live?.campaignId !== null && live?.campaignId !== undefined && allowedCampaignIds.has(live.campaignId)
            ? live.campaignId
            : null

        const metrics = metricsByAgent.get(seat.externalAgentId)
        const dmcCalls = metrics?.dmcCalls ?? 0
        const conversionCalls = metrics?.conversionCalls ?? 0
        return {
          seatId: seat.id,
          externalAgentId: seat.externalAgentId,
          profileId: seat.assignedProfileId,
          extensionNumber: seat.extensionNumber,
          state: live?.state ?? "offline",
          campaignId,
          campaignName: campaignId ? (campaignNames.get(campaignId) ?? `Campanha ${campaignId}`) : null,
          callSid: live?.callSid ?? null,
          startedAt: live?.startedAt ?? null,
          todayConnected: metrics?.connectedCalls ?? 0,
          todayDmc: dmcCalls,
          todayConversions: conversionCalls,
          todayConversionPct: dmcCalls > 0 ? Math.round((conversionCalls / dmcCalls) * 1000) / 10 : 0,
          todaySpeakingSeconds: metrics?.totalSpeakingSeconds ?? 0,
        }
      })

      return new Output(true, [], [], {
        realtimeTopic: getDialerTeamLiveChannelTopic(access.teamId),
        agents,
      })
    } catch (error) {
      console.error("[DialerSgsUseCase.getLive]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Erro ao consultar painel ao vivo da discadora.")],
        null,
      )
    }
  }

  async getRadar(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const { from, to, days } = resolveDateRange(period)
      const [rawRules, seats, callMetrics, liveAgents] = await Promise.all([
        this.repository.getRadarRuleSet(access.teamId),
        this.repository.listSeats({ teamId: access.teamId, status: "ASSIGNED" }),
        this.repository.listAgentMetricsFromCallLogs(access.teamId, from, to),
        ctx.provider.listLiveAgents(ctx.teamCredentials).catch(() => []),
      ])

      const rules = this.radarEvaluator.normalizeRules(rawRules)
      const metricsByAgent = new Map(callMetrics.map((m) => [m.externalAgentId, m]))
      const liveByAgent = new Map(liveAgents.map((l) => [l.externalAgentId, l]))

      const inputs = seats.map((seat) => {
        const metrics = metricsByAgent.get(seat.externalAgentId)
        return {
          externalAgentId: seat.externalAgentId,
          profileId: seat.assignedProfileId,
          totalCalls: metrics?.totalCalls ?? 0,
          connectedCalls: metrics?.connectedCalls ?? 0,
          dmcCalls: metrics?.dmcCalls ?? 0,
          conversionCalls: metrics?.conversionCalls ?? 0,
          totalSpeakingSeconds: metrics?.totalSpeakingSeconds ?? 0,
          liveStatus: liveByAgent.get(seat.externalAgentId) ?? null,
        }
      })

      const alerts = this.radarEvaluator.evaluate(inputs, rules, days)

      return new Output(true, [], [], {
        rules,
        alerts,
        evaluatedAgentsCount: inputs.length,
      })
    } catch (error) {
      console.error("[DialerSgsUseCase.getRadar]", error)
      return new Output(false, [], ["Erro ao carregar alertas do Radar da discadora."], null)
    }
  }

  async updateRadarRules(access: TeamAccess, rawRules: Record<string, unknown>): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const normalized = this.radarEvaluator.normalizeRules(rawRules)
      await this.repository.upsertRadarRuleSet(
        access.teamId,
        normalized as unknown as Record<string, unknown>,
        access.profileId,
      )

      await this.repository.createAuditLog({
        providerAccountId: ctx.account.id,
        teamId: access.teamId,
        actorProfileId: access.profileId,
        action: "RADAR_RULES_UPDATED",
        metadata: normalized as unknown as Record<string, unknown>,
      })

      return new Output(true, ["Regras do Radar atualizadas com sucesso."], [], normalized)
    } catch (error) {
      console.error("[DialerSgsUseCase.updateRadarRules]", error)
      return new Output(false, [], ["Erro ao atualizar regras do Radar da discadora."], null)
    }
  }

  async listCalls(access: TeamAccess, filters: DialerSgsCallsFilterInput): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const page = Math.max(1, filters.page ?? 1)
      const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25))
      const from = filters.from ? new Date(filters.from) : undefined
      const to = filters.to ? new Date(filters.to) : undefined

      const data = await this.repository.listCallLogsForTeam(access.teamId, {
        from: from && !Number.isNaN(from.getTime()) ? from : undefined,
        to: to && !Number.isNaN(to.getTime()) ? to : undefined,
        search: filters.search,
        page,
        pageSize,
      })

      return new Output(true, [], [], {
        items: data.items,
        total: data.total,
        page,
        pageSize,
      })
    } catch (error) {
      console.error("[DialerSgsUseCase.listCalls]", error)
      return new Output(false, [], ["Erro ao listar ligações da discadora."], null)
    }
  }

  async listCampaigns(access: TeamAccess): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const allCampaigns = await ctx.provider.listCampaigns(ctx.teamCredentials)
      const allowed = allCampaigns.filter((c) => ctx.config.externalCampaignIds.includes(c.id))

      return new Output(true, [], [], allowed)
    } catch (error) {
      console.error("[DialerSgsUseCase.listCampaigns]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Erro ao listar campanhas do time na discadora.")],
        null,
      )
    }
  }

  async createCampaign(access: TeamAccess, input: DialerCreateCampaignInput): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const created = await ctx.provider.createCampaign(ctx.teamCredentials, input)
      if (created.id > 0) {
        await this.repository.addCampaignIdToTeamConfig(access.teamId, created.id)
      }

      await this.repository.createAuditLog({
        providerAccountId: ctx.account.id,
        teamId: access.teamId,
        actorProfileId: access.profileId,
        action: "CAMPAIGN_CREATED",
        metadata: {
          campaignId: created.id,
          name: created.name,
          allowsManual: created.allowsManual,
          isPredictive: created.isPredictive,
        },
      })

      return new Output(true, ["Campanha criada com sucesso."], [], created)
    } catch (error) {
      console.error("[DialerSgsUseCase.createCampaign]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Não foi possível criar a campanha na discadora.")],
        null,
      )
    }
  }

  async updateCampaign(
    access: TeamAccess,
    campaignId: number,
    input: DialerUpdateCampaignInput,
  ): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      if (!ctx.config.externalCampaignIds.includes(campaignId)) {
        return new Output(false, [], ["Campanha não autorizada para este time."], null)
      }

      const updated = await ctx.provider.updateCampaign(ctx.teamCredentials, campaignId, input)

      await this.repository.createAuditLog({
        providerAccountId: ctx.account.id,
        teamId: access.teamId,
        actorProfileId: access.profileId,
        action: "CAMPAIGN_UPDATED",
        metadata: {
          campaignId,
          ...input,
        },
      })

      return new Output(true, ["Campanha atualizada com sucesso."], [], updated)
    } catch (error) {
      console.error("[DialerSgsUseCase.updateCampaign]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Não foi possível atualizar a campanha na discadora.")],
        null,
      )
    }
  }

  async getRecordingAccess(access: TeamAccess, callLogId: string): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const callLog = await this.repository.findCallLogByIdForTeam(access.teamId, callLogId)
      if (!callLog) {
        return new Output(false, [], ["Ligação não encontrada para este time."], null)
      }

      const recording = await ctx.provider.getRecordingUrl(
        ctx.teamCredentials,
        callLog.externalCallSid,
      )

      await this.repository.createAuditLog({
        providerAccountId: ctx.account.id,
        teamId: access.teamId,
        actorProfileId: access.profileId,
        targetProfileId: callLog.profileId,
        action: "RECORDING_PLAYED",
        metadata: {
          callLogId: callLog.id,
          externalCallSid: callLog.externalCallSid,
        },
      })

      return new Output(true, [], [], recording)
    } catch (error) {
      console.error("[DialerSgsUseCase.getRecordingAccess]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Não foi possível obter a gravação da ligação.")],
        null,
      )
    }
  }
}

export const dialerSgsUseCase = new DialerSgsUseCase()
