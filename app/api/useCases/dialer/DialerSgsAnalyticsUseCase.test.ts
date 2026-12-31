import { describe, expect, it } from "bun:test"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import { DialerTenantScopeGuard } from "@/app/api/services/dialer/DialerTenantScopeGuard"
import type { IDialerProvider } from "@/lib/dialer-provider/contracts"
import { DialerSgsAnalyticsUseCase } from "./DialerSgsAnalyticsUseCase"

function makeAccess(role: "operator" | "manager", isMaster = false): TeamAccess {
  return {
    supabaseId: "supa-1",
    teamId: "team-1",
    profileId: "prof-mgr",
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

function makeDeps() {
  const upserts: Array<{ externalAgentId: number; totalCalls: number }> = []

  const repository = {
    findTeamConfigByTeamId: async () => ({
      id: "tc-1",
      teamId: "team-1",
      providerAccountId: "acc-1",
      externalTeamId: 10,
      encryptedSupervisorToken: "enc-sup",
      encryptedAgentServiceToken: "enc-agent",
      encryptionKeyId: "primary",
      externalCampaignIds: [501],
      displayName: "Time Alpha",
      isEnabled: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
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
    listEnabledTeamConfigs: async () => [
      {
        id: "tc-1",
        teamId: "team-1",
        providerAccountId: "acc-1",
        externalTeamId: 10,
        encryptedSupervisorToken: "enc-sup",
        encryptedAgentServiceToken: "enc-agent",
        encryptionKeyId: "primary",
        externalCampaignIds: [501],
        displayName: "Time Alpha",
        isEnabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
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
    listAgentMetricsFromCallLogs: async () => [
      {
        externalAgentId: 77,
        profileId: "prof-op-1",
        totalCalls: 25,
        connectedCalls: 10,
        dmcCalls: 6,
        conversionCalls: 2,
        totalSpeakingSeconds: 1200,
      },
    ],
    listProfileNamesByIds: async () => ({
      "prof-op-1": "Corretor Alpha",
    }),
    getTeamCallOverviewStats: async () => ({
      totalCalls: 25,
      connectedCalls: 10,
      dmcCalls: 6,
      conversionCalls: 2,
      totalSpeakingSeconds: 1200,
      byQualification: [{ name: "Agendado", count: 2 }],
    }),
    listCallLogsForTeamRange: async () => [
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
        speakingSeconds: 180,
        startedAt: new Date("2026-12-30T14:00:00.000Z"),
        endedAt: new Date("2026-12-30T14:03:00.000Z"),
        leadActivityId: null,
      },
    ],
    listDailySnapshotsForTeam: async () => [
      {
        id: "snap-1",
        teamId: "team-1",
        profileId: "prof-op-1",
        externalAgentId: 77,
        snapshotDate: new Date("2026-12-30T00:00:00.000Z"),
        loggedSeconds: 1200,
        speakingSeconds: 1200,
        idleSeconds: 0,
        acwSeconds: 0,
        breakSeconds: 0,
        totalCalls: 25,
        connectedCalls: 10,
        dmcCount: 6,
        conversionCount: 2,
      },
    ],
    upsertDailyAgentSnapshot: async (input: { externalAgentId: number; totalCalls: number }) => {
      upserts.push({ externalAgentId: input.externalAgentId, totalCalls: input.totalCalls })
    },
  } as unknown as IDialerRepository

  const provider: Partial<IDialerProvider> = {
    listLists: async () => [
      { id: 10, name: "Mailing Leads Quentes", totalContacts: 200, remainingContacts: 45, status: "active" },
    ],
    listQualifications: async () => [
      { id: 1, name: "Agendado", isDmc: true, isConversion: true, active: true },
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
    ],
  }

  const runtime = {
    getProvider: () => provider as IDialerProvider,
    buildTeamRuntimeCredentials: () => ({
      subdomain: "studio",
      supervisorToken: "sup",
      agentServiceToken: "agt",
    }),
  } as unknown as IDialerProviderRuntimeService

  const useCase = new DialerSgsAnalyticsUseCase(
    repository,
    runtime,
    new DialerTenantScopeGuard(),
    async () => true,
  )

  return { useCase, upserts }
}

describe("DialerSgsAnalyticsUseCase", () => {
  it("bloqueia operador comum nos relatórios analíticos", async () => {
    const { useCase } = makeDeps()
    const op = makeAccess("operator", false)

    const out = await useCase.getRanking(op, {})
    expect(out.isValid).toBe(false)
    expect(out.errorMessages[0]).toContain("Apenas gestores")
  })

  it("retorna ranking, executivo, reuniões, monitoria, listas, qualificações, agentes e login", async () => {
    const { useCase } = makeDeps()
    const manager = makeAccess("manager")

    const [ranking, executive, meetings, monitoring, lists, qualifications, agents, login] =
      await Promise.all([
        useCase.getRanking(manager, {}),
        useCase.getExecutive(manager, {}),
        useCase.getMeetings(manager, {}),
        useCase.getMonitoring(manager, {}),
        useCase.listMailingLists(manager),
        useCase.listQualifications(manager),
        useCase.listAgentsReport(manager, {}),
        useCase.getLoginReport(manager, {}),
      ])

    expect(ranking.isValid).toBe(true)
    expect((ranking.result as { items: Array<{ agentName: string }> }).items[0]?.agentName).toBe(
      "Corretor Alpha",
    )
    expect(executive.isValid).toBe(true)
    expect((executive.result as { dailySeries: unknown[] }).dailySeries.length).toBe(1)
    expect(meetings.isValid).toBe(true)
    expect((meetings.result as { total: number }).total).toBe(1)
    expect(monitoring.isValid).toBe(true)
    expect((monitoring.result as { total: number }).total).toBe(1)
    expect(lists.isValid).toBe(true)
    expect((lists.result as Array<{ name: string }>)[0]?.name).toBe("Mailing Leads Quentes")
    expect(qualifications.isValid).toBe(true)
    expect((qualifications.result as Array<{ isConversion: boolean }>)[0]?.isConversion).toBe(true)
    expect(agents.isValid).toBe(true)
    expect((agents.result as { items: Array<{ currentState: string }> }).items[0]?.currentState).toBe(
      "idle",
    )
    expect(login.isValid).toBe(true)
    expect((login.result as { items: Array<{ totalCalls: number }> }).items[0]?.totalCalls).toBe(25)
  })

  it("sincroniza snapshots diários por time de forma idempotente", async () => {
    const { useCase, upserts } = makeDeps()
    const out = await useCase.syncDailySnapshots(new Date("2026-12-30T18:00:00.000Z"))

    expect(out.isValid).toBe(true)
    expect(upserts).toEqual([
      { externalAgentId: 77, totalCalls: 25 },
      { externalAgentId: 77, totalCalls: 25 },
    ])
  })
})
