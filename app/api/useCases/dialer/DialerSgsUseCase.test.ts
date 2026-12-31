import { describe, expect, it } from "bun:test"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import { DialerRadarEvaluatorService } from "@/app/api/services/dialer/DialerRadarEvaluatorService"
import { DialerTenantScopeGuard } from "@/app/api/services/dialer/DialerTenantScopeGuard"
import type { IDialerProvider } from "@/lib/dialer-provider/contracts"
import { DialerSgsUseCase } from "./DialerSgsUseCase"

function makeAccess(
  role: "operator" | "manager" | "backoffice",
  isMaster = false,
  teamId = "team-1",
): TeamAccess {
  return {
    supabaseId: "supa-1",
    teamId,
    profileId: "prof-manager",
    profileEmail: "gestor@studio.test",
    profileName: "Gestor",
    isMaster,
    managerId: "prof-master",
    canCreateAccountUsers: false,
    canManageAccountTeams: true,
    canTransferAccountLeads: true,
    canViewAllTeams: false,
    userTimezone: "America/Sao_Paulo",
    teamMember: { role, functions: [] },
  }
}

function makeDeps(options?: { callLogOwned?: boolean }) {
  const audits: Array<{ action: string; metadata?: Record<string, unknown> | null }> = []
  let persistedRules: Record<string, unknown> | null = null

  const repository = {
    findTeamConfigByTeamId: async (teamId: string) =>
      teamId === "team-1"
        ? {
            id: "tc-1",
            teamId: "team-1",
            providerAccountId: "acc-1",
            externalTeamId: 10,
            encryptedSupervisorToken: "enc-sup",
            encryptedAgentServiceToken: "enc-agent",
            encryptionKeyId: "primary",
            externalCampaignIds: [501, 502],
            displayName: "Time Alpha",
            isEnabled: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          }
        : null,
    findProviderAccountById: async () => ({
      id: "acc-1",
      providerKey: "mock_dialer",
      accountLabel: "Conta Master",
      subdomain: "studio",
      sipDomain: "studio.local",
      sipWssUrl: "wss://mock.local",
      encryptedManagerToken: "enc-mgr",
      encryptedAgentServiceToken: "enc-agent",
      encryptionKeyId: "primary",
      webhookSecretHash: "hash",
      webhookExternalId: 1,
      isActive: true,
      lastHealthCheckAt: new Date(),
      lastHealthStatus: "OK",
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
    listSeats: async () => [
      {
        id: "seat-1",
        providerAccountId: "acc-1",
        externalAgentId: 77,
        telephonyId: "9077",
        extensionNumber: "1077",
        encryptedExtensionPassword: "enc-pw",
        encryptionKeyId: "primary",
        status: "ASSIGNED" as const,
        assignedTeamId: "team-1",
        assignedProfileId: "prof-op-1",
        assignedAt: new Date(),
        revokedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    listSeatsByAccount: async () => [
      {
        id: "seat-1",
        providerAccountId: "acc-1",
        externalAgentId: 77,
        telephonyId: "9077",
        extensionNumber: "1077",
        encryptedExtensionPassword: "enc-pw",
        encryptionKeyId: "primary",
        status: "ASSIGNED" as const,
        assignedTeamId: "team-1",
        assignedProfileId: "prof-op-1",
        assignedAt: new Date(),
        revokedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "seat-other",
        providerAccountId: "acc-1",
        externalAgentId: 88,
        telephonyId: "9088",
        extensionNumber: "1088",
        encryptedExtensionPassword: "enc-pw",
        encryptionKeyId: "primary",
        status: "ASSIGNED" as const,
        assignedTeamId: "team-2",
        assignedProfileId: "prof-op-2",
        assignedAt: new Date(),
        revokedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    getTeamCallOverviewStats: async () => ({
      totalCalls: 40,
      connectedCalls: 12,
      dmcCalls: 5,
      conversionCalls: 2,
      totalSpeakingSeconds: 1800,
      byQualification: [{ name: "Agendado", count: 2 }],
    }),
    listCallLogsForTeam: async () => ({
      items: [
        {
          id: "call-1",
          teamId: "team-1",
          leadId: "lead-1",
          profileId: "prof-op-1",
          externalCallId: "ext-1",
          externalCallSid: "sid-1",
          externalCampaignId: 501,
          externalAgentId: 77,
          phone: "5511999990000",
          direction: "MANUAL" as const,
          status: "finished",
          qualificationId: 1,
          qualificationName: "Agendado",
          isDmc: true,
          isConversion: true,
          speakingSeconds: 120,
          startedAt: new Date(),
          endedAt: new Date(),
          leadActivityId: null,
        },
      ],
      total: 1,
    }),
    listAgentMetricsFromCallLogs: async () => [
      {
        externalAgentId: 77,
        profileId: "prof-op-1",
        totalCalls: 8,
        connectedCalls: 1,
        dmcCalls: 0,
        conversionCalls: 0,
        totalSpeakingSeconds: 90,
      },
    ],
    getRadarRuleSet: async () => persistedRules,
    upsertRadarRuleSet: async (_teamId: string, rulesJson: Record<string, unknown>) => {
      persistedRules = rulesJson
      return rulesJson
    },
    findCallLogByIdForTeam: async (teamId: string, callLogId: string) => {
      if (options?.callLogOwned === false || teamId !== "team-1") return null
      return {
        id: callLogId,
        teamId: "team-1",
        leadId: "lead-1",
        profileId: "prof-op-1",
        externalCallId: "ext-1",
        externalCallSid: "sid-owned-1",
        externalCampaignId: 501,
        externalAgentId: 77,
        phone: "5511999990000",
        direction: "MANUAL" as const,
        status: "finished",
        qualificationId: null,
        qualificationName: null,
        isDmc: false,
        isConversion: false,
        speakingSeconds: 95,
        startedAt: new Date(),
        endedAt: new Date(),
        leadActivityId: null,
      }
    },
    createAuditLog: async (entry: { action: string; metadata?: Record<string, unknown> | null }) => {
      audits.push({ action: entry.action, metadata: entry.metadata ?? null })
    },
    addCampaignIdToTeamConfig: async (teamId: string, campaignId: number) => {
      audits.push({ action: "TEAM_CAMPAIGN_LINKED", metadata: { teamId, campaignId } })
      return {
        id: "tc-1",
        teamId,
        providerAccountId: "acc-1",
        externalTeamId: 10,
        encryptedSupervisorToken: "enc-sup",
        encryptedAgentServiceToken: "enc-agent",
        encryptionKeyId: "primary",
        externalCampaignIds: [501, 502, campaignId],
        displayName: "Time Alpha",
        isEnabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    },
  } as unknown as IDialerRepository

  const provider: Partial<IDialerProvider> = {
    listCampaigns: async () => [
      {
        id: 501,
        name: "Campanha Alpha",
        allowsManual: true,
        exitManualMode: false,
        callMode: "manual",
        paused: false,
        isOnActiveTime: true,
        isPredictive: false,
        acwTimeout: 30,
      },
      {
        id: 999,
        name: "Campanha Outro Time",
        allowsManual: true,
        exitManualMode: false,
        callMode: "manual",
        paused: false,
        isOnActiveTime: true,
        isPredictive: false,
        acwTimeout: 30,
      },
    ],
    listLiveAgents: async () => [
      {
        externalAgentId: 77,
        state: "idle",
        campaignId: 501,
        callId: null,
        callSid: null,
        startedAt: new Date().toISOString(),
        rawStatus: "idle",
      },
      {
        externalAgentId: 88,
        state: "on_call",
        campaignId: 999,
        callId: "c-other",
        callSid: "s-other",
        startedAt: new Date().toISOString(),
        rawStatus: "on_call",
      },
    ],
    getRecordingUrl: async () => ({
      url: "https://recordings.local/signed.mp3",
      expiresInSeconds: 3600,
    }),
    createCampaign: async (_creds, input) => ({
      id: 504,
      name: input.name,
      allowsManual: input.allowsManual,
      exitManualMode: false,
      callMode: input.isPredictive ? "predictive" : "manual",
      paused: false,
      isOnActiveTime: true,
      isPredictive: input.isPredictive,
      acwTimeout: input.acwTimeout ?? 30,
    }),
    updateCampaign: async (_creds, campaignId, input) => ({
      id: campaignId,
      name: input.name ?? "Campanha Alpha",
      allowsManual: input.allowsManual ?? true,
      exitManualMode: false,
      callMode: "manual",
      paused: input.paused ?? false,
      isOnActiveTime: true,
      isPredictive: false,
      acwTimeout: input.acwTimeout ?? 30,
    }),
  }

  const runtime = {
    getProvider: () => provider as IDialerProvider,
    buildTeamRuntimeCredentials: () => ({
      subdomain: "studio",
      supervisorToken: "sup",
      agentServiceToken: "agt",
    }),
  } as unknown as IDialerProviderRuntimeService

  const useCase = new DialerSgsUseCase(
    repository,
    runtime,
    new DialerTenantScopeGuard(),
    new DialerRadarEvaluatorService(),
    async () => true,
  )

  return { useCase, audits }
}

describe("DialerSgsUseCase", () => {
  it("bloqueia operador comum em todas as operações SGS", async () => {
    const { useCase } = makeDeps()
    const opAccess = makeAccess("operator", false)

    const results = await Promise.all([
      useCase.getOverview(opAccess, {}),
      useCase.getLive(opAccess),
      useCase.getRadar(opAccess, {}),
      useCase.updateRadarRules(opAccess, { minDailyHours: 5 }),
      useCase.listCalls(opAccess, { page: 1, pageSize: 10 }),
      useCase.listCampaigns(opAccess),
      useCase.createCampaign(opAccess, { name: "Nova", allowsManual: true, isPredictive: false }),
      useCase.updateCampaign(opAccess, 501, { paused: true }),
      useCase.getRecordingAccess(opAccess, "11111111-1111-4111-8111-111111111111"),
    ])

    for (const out of results) {
      expect(out.isValid).toBe(false)
      expect(out.errorMessages[0]).toContain("Apenas gestores")
    }
  })

  it("aplica barreira dupla multi-tenant em campanhas e agentes ao vivo", async () => {
    const { useCase } = makeDeps()
    const manager = makeAccess("manager", false)

    const campaignsOut = await useCase.listCampaigns(manager)
    expect(campaignsOut.isValid).toBe(true)
    const campaigns = campaignsOut.result as Array<{ id: number }>
    expect(campaigns.map((c) => c.id)).toEqual([501])

    const liveOut = await useCase.getLive(manager)
    expect(liveOut.isValid).toBe(true)
    const livePayload = liveOut.result as { agents: Array<{ externalAgentId: number }> }
    expect(livePayload.agents.map((a) => a.externalAgentId)).toEqual([77])
  })

  it("avalia regras do Radar e audita atualização de parâmetros", async () => {
    const { useCase, audits } = makeDeps()
    const master = makeAccess("operator", true)

    const updateOut = await useCase.updateRadarRules(master, { minDailyHours: 6, minDailyCalls: 30 })
    expect(updateOut.isValid).toBe(true)
    expect(audits.some((a) => a.action === "RADAR_RULES_UPDATED")).toBe(true)

    const radarOut = await useCase.getRadar(master, {})
    expect(radarOut.isValid).toBe(true)
    const radar = radarOut.result as {
      alerts: Array<{ ruleNumber: number; externalAgentId: number }>
      rules: { minDailyHours: number; minDailyCalls: number }
    }
    expect(radar.rules.minDailyHours).toBe(6)
    expect(radar.rules.minDailyCalls).toBe(30)
    expect(radar.alerts.length).toBeGreaterThan(0)
    expect(radar.alerts.every((a) => a.externalAgentId === 77)).toBe(true)
  })

  it("nega gravação de outro time e registra auditoria ao reproduzir gravação própria", async () => {
    const deniedDeps = makeDeps({ callLogOwned: false })
    const denied = await deniedDeps.useCase.getRecordingAccess(
      makeAccess("manager"),
      "11111111-1111-4111-8111-111111111111",
    )
    expect(denied.isValid).toBe(false)

    const ownedDeps = makeDeps({ callLogOwned: true })
    const allowed = await ownedDeps.useCase.getRecordingAccess(
      makeAccess("manager"),
      "22222222-2222-4222-8222-222222222222",
    )
    expect(allowed.isValid).toBe(true)
    expect(ownedDeps.audits.some((a) => a.action === "RECORDING_PLAYED")).toBe(true)
  })

  it("permite criar e editar/pausar campanha apenas para manager/master/backoffice", async () => {
    const { useCase, audits } = makeDeps()
    const manager = makeAccess("manager", false)

    const createdOut = await useCase.createCampaign(manager, {
      name: "Plano Saúde Empresarial",
      allowsManual: true,
      isPredictive: false,
      acwTimeout: 25,
    })
    expect(createdOut.isValid).toBe(true)
    expect((createdOut.result as { id: number }).id).toBe(504)
    expect(audits.some((a) => a.action === "TEAM_CAMPAIGN_LINKED")).toBe(true)
    expect(audits.some((a) => a.action === "CAMPAIGN_CREATED")).toBe(true)

    const forbiddenOut = await useCase.updateCampaign(manager, 999, { paused: true })
    expect(forbiddenOut.isValid).toBe(false)

    const updatedOut = await useCase.updateCampaign(manager, 501, {
      name: "Campanha Alpha Editada",
      paused: true,
    })
    expect(updatedOut.isValid).toBe(true)
    expect((updatedOut.result as { paused: boolean }).paused).toBe(true)
    expect(audits.some((a) => a.action === "CAMPAIGN_UPDATED")).toBe(true)
  })
})
