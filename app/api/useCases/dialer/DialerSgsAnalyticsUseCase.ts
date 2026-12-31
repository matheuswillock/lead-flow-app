import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerRepository } from "@/app/api/infra/data/repositories/dialer/DialerRepository"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import { dialerProviderRuntimeService } from "@/app/api/services/dialer/DialerProviderRuntimeService"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import { dialerTenantScopeGuard } from "@/app/api/services/dialer/DialerTenantScopeGuard"
import type { IDialerTenantScopeGuard } from "@/app/api/services/dialer/IDialerTenantScopeGuard"
import { teamHasProductFeature } from "@/lib/billing/team-has-product-feature"
import {
  DialerProviderError,
  sanitizeDialerErrorMessage,
} from "@/lib/dialer-provider/error-sanitizer"
import { Output } from "@/lib/output"
import type { IDialerSgsAnalyticsUseCase } from "./IDialerSgsAnalyticsUseCase"
import type { DialerSgsPeriodInput } from "./IDialerSgsUseCase"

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
} {
  const now = new Date()
  const defaultFrom = new Date(now)
  defaultFrom.setDate(defaultFrom.getDate() - 6)
  defaultFrom.setHours(0, 0, 0, 0)

  const parsedFrom = period.from ? new Date(period.from) : defaultFrom
  const parsedTo = period.to ? new Date(period.to) : now

  return {
    from: Number.isNaN(parsedFrom.getTime()) ? defaultFrom : parsedFrom,
    to: Number.isNaN(parsedTo.getTime()) ? now : parsedTo,
  }
}

function toSaoPauloDateKey(date: Date): string {
  return date.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })
}

function extractError(error: unknown, fallback: string): string {
  if (error instanceof DialerProviderError) return error.publicMessage
  return sanitizeDialerErrorMessage(error instanceof Error ? error.message : null) || fallback
}

export class DialerSgsAnalyticsUseCase implements IDialerSgsAnalyticsUseCase {
  constructor(
    private readonly repository: IDialerRepository = dialerRepository,
    private readonly runtime: IDialerProviderRuntimeService = dialerProviderRuntimeService,
    private readonly scopeGuard: IDialerTenantScopeGuard = dialerTenantScopeGuard,
    private readonly hasFeature: HasFeatureFn = (teamId) =>
      teamHasProductFeature(teamId, "discador", "discador"),
  ) {}

  private async resolveManagerContext(access: TeamAccess) {
    if (!isManagerOrMaster(access)) {
      return {
        ok: false as const,
        message: "Apenas gestores ou o master do time podem acessar o painel analítico da discadora.",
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

    return { ok: true as const, config, account, provider, teamCredentials }
  }

  async getRanking(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const { from, to } = resolveDateRange(period)
      const [metrics, seats] = await Promise.all([
        this.repository.listAgentMetricsFromCallLogs(access.teamId, from, to),
        this.repository.listSeats({ teamId: access.teamId, status: "ASSIGNED" }),
      ])

      const seatMap = new Map(seats.map((s) => [s.externalAgentId, s]))
      const profileIds = [
        ...metrics.map((m) => m.profileId).filter((v): v is string => Boolean(v)),
        ...seats.map((s) => s.assignedProfileId).filter((v): v is string => Boolean(v)),
      ]
      const namesByProfileId = await this.repository.listProfileNamesByIds(profileIds)

      const rows = metrics
        .map((m) => {
          const seat = seatMap.get(m.externalAgentId)
          const profileId = m.profileId ?? seat?.assignedProfileId ?? null
          const agentName =
            (profileId ? namesByProfileId[profileId] : null) ??
            `Ramal ${seat?.extensionNumber ?? m.externalAgentId}`
          const connectionRatePct =
            m.totalCalls > 0 ? Math.round((m.connectedCalls / m.totalCalls) * 100) : 0
          const conversionRatePct =
            m.dmcCalls > 0 ? Math.round((m.conversionCalls / m.dmcCalls) * 100) : 0
          const avgSpeakingSeconds =
            m.connectedCalls > 0 ? Math.round(m.totalSpeakingSeconds / m.connectedCalls) : 0

          return {
            externalAgentId: m.externalAgentId,
            profileId,
            agentName,
            extensionNumber: seat?.extensionNumber ?? null,
            totalCalls: m.totalCalls,
            connectedCalls: m.connectedCalls,
            dmcCalls: m.dmcCalls,
            conversionCalls: m.conversionCalls,
            totalSpeakingSeconds: m.totalSpeakingSeconds,
            avgSpeakingSeconds,
            connectionRatePct,
            conversionRatePct,
          }
        })
        .sort((a, b) => {
          if (b.conversionCalls !== a.conversionCalls) return b.conversionCalls - a.conversionCalls
          if (b.dmcCalls !== a.dmcCalls) return b.dmcCalls - a.dmcCalls
          return b.connectedCalls - a.connectedCalls
        })

      return new Output(true, [], [], { from: from.toISOString(), to: to.toISOString(), items: rows })
    } catch (error) {
      console.error("[DialerSgsAnalyticsUseCase.getRanking]", error)
      return new Output(false, [], ["Erro ao carregar ranking da discadora."], null)
    }
  }

  async getExecutive(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const { from, to } = resolveDateRange(period)
      const [overview, calls] = await Promise.all([
        this.repository.getTeamCallOverviewStats(access.teamId, from, to),
        this.repository.listCallLogsForTeamRange(access.teamId, from, to, { limit: null }),
      ])

      const byDayMap = new Map<
        string,
        {
          date: string
          totalCalls: number
          connectedCalls: number
          dmcCalls: number
          conversionCalls: number
          speakingSeconds: number
        }
      >()

      let meetingSpeakingSum = 0
      let meetingCount = 0
      let mobileCalls = 0
      const shortMeetings: Array<{
        id: string
        leadId: string | null
        startedAt: string
        phone: string
        speakingSeconds: number
        externalAgentId: number | null
        profileId: string | null
      }> = []
      const hourCounts = new Map<string, number>()

      for (const call of calls) {
        const key = toSaoPauloDateKey(call.startedAt)
        const current = byDayMap.get(key) ?? {
          date: key,
          totalCalls: 0,
          connectedCalls: 0,
          dmcCalls: 0,
          conversionCalls: 0,
          speakingSeconds: 0,
        }
        current.totalCalls += 1
        if (call.speakingSeconds > 0) current.connectedCalls += 1
        if (call.isDmc) current.dmcCalls += 1
        if (call.isConversion) {
          current.conversionCalls += 1
          meetingCount += 1
          meetingSpeakingSum += call.speakingSeconds
          if (call.speakingSeconds < 150) {
            shortMeetings.push({
              id: call.id,
              leadId: call.leadId,
              startedAt: call.startedAt.toISOString(),
              phone: call.phone,
              speakingSeconds: call.speakingSeconds,
              externalAgentId: call.externalAgentId,
              profileId: call.profileId,
            })
          }
          const spHour = call.startedAt.toLocaleString("en-GB", {
            timeZone: "America/Sao_Paulo",
            weekday: "short",
            hour: "2-digit",
            hour12: false,
          })
          hourCounts.set(spHour, (hourCounts.get(spHour) ?? 0) + 1)
        }
        const digits = call.phone.replace(/\D/g, "")
        if (digits.length >= 11 && digits[digits.length - 9] === "9") {
          mobileCalls += 1
        }
        current.speakingSeconds += call.speakingSeconds
        byDayMap.set(key, current)
      }

      const namesByProfileId = await this.repository.listProfileNamesByIds(
        shortMeetings.map((m) => m.profileId).filter((v): v is string => Boolean(v)),
      )

      const dailySeries = Array.from(byDayMap.values()).sort((a, b) =>
        a.date.localeCompare(b.date),
      )

      return new Output(true, [], [], {
        from: from.toISOString(),
        to: to.toISOString(),
        summary: {
          ...overview,
          connectionRatePct:
            overview.totalCalls > 0
              ? Math.round((overview.connectedCalls / overview.totalCalls) * 100)
              : 0,
          dmcRatePct:
            overview.totalCalls > 0
              ? Math.round((overview.dmcCalls / overview.totalCalls) * 100)
              : 0,
          conversionOnDmcPct:
            overview.dmcCalls > 0
              ? Math.round((overview.conversionCalls / overview.dmcCalls) * 100)
              : 0,
          avgMeetingDurationSeconds:
            meetingCount > 0 ? Math.round(meetingSpeakingSum / meetingCount) : 0,
          shortMeetingsCount: shortMeetings.length,
          callsPerMeeting:
            overview.conversionCalls > 0
              ? Math.round(overview.totalCalls / overview.conversionCalls)
              : 0,
          dmcPerMeeting:
            overview.conversionCalls > 0
              ? Math.round((overview.dmcCalls / overview.conversionCalls) * 10) / 10
              : 0,
          mobilePct: calls.length > 0 ? Math.round((mobileCalls / calls.length) * 1000) / 10 : 0,
        },
        dailySeries,
        shortMeetings: shortMeetings.slice(0, 20).map((m) => ({
          ...m,
          agentName:
            (m.profileId ? namesByProfileId[m.profileId] : null) ??
            `Agente #${m.externalAgentId ?? "—"}`,
        })),
        meetingsByWeekdayHour: Array.from(hourCounts.entries()).map(([slot, count]) => ({
          slot,
          count,
        })),
      })
    } catch (error) {
      console.error("[DialerSgsAnalyticsUseCase.getExecutive]", error)
      return new Output(false, [], ["Erro ao carregar visão executiva da discadora."], null)
    }
  }

  async getMeetings(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const { from, to } = resolveDateRange(period)
      const calls = await this.repository.listCallLogsForTeamRange(access.teamId, from, to, {
        onlyConversions: true,
        limit: 200,
      })
      const namesByProfileId = await this.repository.listProfileNamesByIds(
        calls.map((c) => c.profileId).filter((v): v is string => Boolean(v)),
      )

      const items = calls.map((c) => ({
        ...c,
        agentName:
          (c.profileId ? namesByProfileId[c.profileId] : null) ??
          (c.externalAgentId ? `Agente #${c.externalAgentId}` : "Operador"),
      }))

      return new Output(true, [], [], {
        from: from.toISOString(),
        to: to.toISOString(),
        total: items.length,
        items,
      })
    } catch (error) {
      console.error("[DialerSgsAnalyticsUseCase.getMeetings]", error)
      return new Output(false, [], ["Erro ao carregar reuniões geradas pela discadora."], null)
    }
  }

  async getMonitoring(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const { from, to } = resolveDateRange(period)
      const calls = await this.repository.listCallLogsForTeamRange(access.teamId, from, to, {
        minSpeakingSeconds: 15,
        limit: 100,
      })
      const namesByProfileId = await this.repository.listProfileNamesByIds(
        calls.map((c) => c.profileId).filter((v): v is string => Boolean(v)),
      )

      const items = calls.map((c) => ({
        ...c,
        agentName:
          (c.profileId ? namesByProfileId[c.profileId] : null) ??
          (c.externalAgentId ? `Agente #${c.externalAgentId}` : "Operador"),
      }))

      return new Output(true, [], [], {
        from: from.toISOString(),
        to: to.toISOString(),
        total: items.length,
        items,
      })
    } catch (error) {
      console.error("[DialerSgsAnalyticsUseCase.getMonitoring]", error)
      return new Output(false, [], ["Erro ao carregar monitoria de qualidade."], null)
    }
  }

  async listMailingLists(access: TeamAccess): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const lists = await ctx.provider.listLists(ctx.teamCredentials)
      return new Output(true, [], [], lists)
    } catch (error) {
      console.error("[DialerSgsAnalyticsUseCase.listMailingLists]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Erro ao listar mailings do time na discadora.")],
        null,
      )
    }
  }

  async listQualifications(access: TeamAccess): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const qualifications = await ctx.provider.listQualifications(ctx.teamCredentials)
      return new Output(true, [], [], qualifications)
    } catch (error) {
      console.error("[DialerSgsAnalyticsUseCase.listQualifications]", error)
      return new Output(
        false,
        [],
        [extractError(error, "Erro ao listar qualificações da discadora.")],
        null,
      )
    }
  }

  async listAgentsReport(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const { from, to } = resolveDateRange(period)
      const [seats, metrics, liveAgents] = await Promise.all([
        this.repository.listSeats({ teamId: access.teamId, status: "ASSIGNED" }),
        this.repository.listAgentMetricsFromCallLogs(access.teamId, from, to),
        ctx.provider.listLiveAgents(ctx.teamCredentials).catch(() => []),
      ])

      const namesByProfileId = await this.repository.listProfileNamesByIds(
        seats.map((s) => s.assignedProfileId).filter((v): v is string => Boolean(v)),
      )
      const metricsMap = new Map(metrics.map((m) => [m.externalAgentId, m]))
      const liveMap = new Map(liveAgents.map((l) => [l.externalAgentId, l]))

      const items = seats.map((seat) => {
        const m = metricsMap.get(seat.externalAgentId)
        const live = liveMap.get(seat.externalAgentId)
        return {
          seatId: seat.id,
          externalAgentId: seat.externalAgentId,
          profileId: seat.assignedProfileId,
          agentName:
            (seat.assignedProfileId ? namesByProfileId[seat.assignedProfileId] : null) ??
            `Ramal ${seat.extensionNumber ?? seat.externalAgentId}`,
          extensionNumber: seat.extensionNumber,
          currentState: live?.state ?? "offline",
          totalCalls: m?.totalCalls ?? 0,
          connectedCalls: m?.connectedCalls ?? 0,
          dmcCalls: m?.dmcCalls ?? 0,
          conversionCalls: m?.conversionCalls ?? 0,
          totalSpeakingSeconds: m?.totalSpeakingSeconds ?? 0,
        }
      })

      return new Output(true, [], [], { from: from.toISOString(), to: to.toISOString(), items })
    } catch (error) {
      console.error("[DialerSgsAnalyticsUseCase.listAgentsReport]", error)
      return new Output(false, [], ["Erro ao carregar relatório de agentes da discadora."], null)
    }
  }

  async getLoginReport(access: TeamAccess, period: DialerSgsPeriodInput): Promise<Output> {
    try {
      const ctx = await this.resolveManagerContext(access)
      if (!ctx.ok) return new Output(false, [], [ctx.message], null)

      const { from, to } = resolveDateRange(period)
      const snapshots = await this.repository.listDailySnapshotsForTeam(access.teamId, from, to)
      const namesByProfileId = await this.repository.listProfileNamesByIds(
        snapshots.map((s) => s.profileId).filter((v): v is string => Boolean(v)),
      )

      const items = snapshots.map((s) => ({
        ...s,
        snapshotDate: s.snapshotDate.toISOString().slice(0, 10),
        agentName:
          (s.profileId ? namesByProfileId[s.profileId] : null) ?? `Agente #${s.externalAgentId}`,
      }))

      return new Output(true, [], [], { from: from.toISOString(), to: to.toISOString(), items })
    } catch (error) {
      console.error("[DialerSgsAnalyticsUseCase.getLoginReport]", error)
      return new Output(false, [], ["Erro ao carregar histórico de presença e jornada."], null)
    }
  }

  async syncDailySnapshots(referenceDate = new Date()): Promise<Output> {
    try {
      const todayKey = toSaoPauloDateKey(referenceDate)
      const yesterdayKey = toSaoPauloDateKey(
        new Date(referenceDate.getTime() - 24 * 60 * 60 * 1000),
      )
      const dayKeys = yesterdayKey === todayKey ? [todayKey] : [yesterdayKey, todayKey]

      const teamConfigs = await this.repository.listEnabledTeamConfigs()
      let snapshotsUpserted = 0

      for (const dayKey of dayKeys) {
        const from = new Date(`${dayKey}T00:00:00.000-03:00`)
        const to = new Date(`${dayKey}T23:59:59.999-03:00`)
        const snapshotDate = new Date(`${dayKey}T00:00:00.000Z`)

        for (const config of teamConfigs) {
          const metrics = await this.repository.listAgentMetricsFromCallLogs(
            config.teamId,
            from,
            to,
          )
          for (const m of metrics) {
            await this.repository.upsertDailyAgentSnapshot({
              teamId: config.teamId,
              profileId: m.profileId,
              externalAgentId: m.externalAgentId,
              snapshotDate,
              loggedSeconds: m.totalSpeakingSeconds,
              speakingSeconds: m.totalSpeakingSeconds,
              idleSeconds: 0,
              acwSeconds: 0,
              breakSeconds: 0,
              totalCalls: m.totalCalls,
              connectedCalls: m.connectedCalls,
              dmcCount: m.dmcCalls,
              conversionCount: m.conversionCalls,
            })
            snapshotsUpserted += 1
          }
        }
      }

      return new Output(true, [`${snapshotsUpserted} snapshot(s) diário(s) sincronizado(s).`], [], {
        dayKey: todayKey,
        dayKeys,
        teamsProcessed: teamConfigs.length,
        snapshotsUpserted,
      })
    } catch (error) {
      console.error("[DialerSgsAnalyticsUseCase.syncDailySnapshots]", error)
      return new Output(false, [], ["Erro ao sincronizar snapshots diários da discadora."], null)
    }
  }
}

export const dialerSgsAnalyticsUseCase = new DialerSgsAnalyticsUseCase()
