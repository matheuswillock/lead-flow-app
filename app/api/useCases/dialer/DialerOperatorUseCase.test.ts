import { describe, expect, it } from "bun:test"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import { DialerOperatorUseCase } from "./DialerOperatorUseCase"

function makeAccess(role: "operator" | "manager", isMaster = false): TeamAccess {
  return {
    supabaseId: "supa-1",
    teamId: "team-1",
    profileId: "prof-1",
    profileEmail: "op@studio.test",
    profileName: "Operador",
    isMaster,
    managerId: "master-1",
    canCreateAccountUsers: false,
    canManageAccountTeams: false,
    canTransferAccountLeads: false,
    canViewAllTeams: false,
    userTimezone: "America/Sao_Paulo",
    teamMember: { role, functions: ["SDR"] },
  }
}

function makeDeps(agentState: "offline" | "idle" | "manual" | "on_call" | "work_break", currentCampaignId: number | null) {
  const proxyCalls: Array<{ path: string; body?: Record<string, unknown> }> = []
  const audits: string[] = []

  const repo = {
    findTeamConfigByTeamId: async () => ({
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
    }),
    findAssignedSeatByProfile: async () => ({
      id: "seat-1",
      providerAccountId: "acc-1",
      externalAgentId: 77,
      telephonyId: "9077",
      extensionNumber: "1077",
      encryptedExtensionPassword: "enc-pw",
      encryptionKeyId: "primary",
      status: "ASSIGNED" as const,
      assignedTeamId: "team-1",
      assignedProfileId: "prof-1",
      assignedAt: new Date(),
      revokedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
    findProviderAccountById: async () => ({
      id: "acc-1",
      providerKey: "mock_dialer",
      accountLabel: "Conta",
      subdomain: "studio",
      sipDomain: "studio.local",
      sipWssUrl: "wss://sip.studio.local",
      encryptedMasterToken: "enc-m",
      encryptionKeyId: "primary",
      webhookSecretHash: null,
      isActive: true,
      maxSeats: 10,
      maxCampaigns: 5,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
    findLeadByIdInTeam: async () => ({
      id: "lead-1",
      name: "Lead Teste",
      phone: "11999998888",
      phoneE164: "5511999998888",
    }),
    createAuditLog: async (data: { action: string }) => {
      audits.push(data.action)
    },
  } as unknown as IDialerRepository

  const runtime = {
    getProvider: () => ({
      providerKey: "mock_dialer",
      listCampaigns: async () => [
        {
          id: 501,
          name: "Campanha Paused",
          allowsManual: true,
          exitManualMode: false,
          callMode: "manual",
          paused: true,
          isOnActiveTime: true,
          isPredictive: false,
          acwTimeout: 20,
        },
        {
          id: 502,
          name: "Campanha Ativa Manual",
          allowsManual: true,
          exitManualMode: false,
          callMode: "manual",
          paused: false,
          isOnActiveTime: true,
          isPredictive: false,
          acwTimeout: 20,
        },
      ],
      getAgentStatus: async () => ({
        externalAgentId: 77,
        state: agentState,
        campaignId: currentCampaignId,
        callId: null,
        callSid: null,
        startedAt: null,
        rawStatus: null,
      }),
      executeAgentAction: async (input: { request: { path: string; body?: Record<string, unknown> } }) => {
        proxyCalls.push({ path: input.request.path, body: input.request.body })
        return { ok: true }
      },
      buildSipRegistrationConfig: (input: { telephonyId: string; sipDomain: string; extensionNumber: string; extensionPassword: string }) => ({
        wssUrl: "wss://sip.studio.local",
        sipUri: `sip:${input.telephonyId}@${input.sipDomain}`,
        telephonyId: input.telephonyId,
        extensionNumber: input.extensionNumber,
        extensionPassword: input.extensionPassword,
        registerExpiresSeconds: 30,
        sessionTimers: false,
        noAnswerTimeoutSeconds: 60,
        iceServers: [],
      }),
    }),
    buildTeamRuntimeCredentials: () => ({}),
    decryptSecret: () => "decrypted-pw",
  } as unknown as IDialerProviderRuntimeService

  const useCase = new DialerOperatorUseCase(repo, runtime, undefined, async () => true)
  return { useCase, proxyCalls, audits }
}

describe("DialerOperatorUseCase", () => {
  it("blocks operators from switching campaigns while allowing manager/master", async () => {
    const opDeps = makeDeps("idle", 501)
    const opAttempt = await opDeps.useCase.proxyAction(makeAccess("operator"), {
      method: "POST",
      path: "agent/login",
      body: { campaign: 502, mode: "manual" },
    })
    expect(opAttempt.isValid).toBe(false)
    expect(opAttempt.errorMessages[0]).toContain("gestores ou o master")

    const mgrDeps = makeDeps("idle", 501)
    const mgrAttempt = await mgrDeps.useCase.proxyAction(makeAccess("manager"), {
      method: "POST",
      path: "agent/login",
      body: { campaign: 502, mode: "manual" },
    })
    expect(mgrAttempt.isValid).toBe(true)
  })

  it("click-to-call auto-selects active manual campaign, enters manual mode, dials, and never exits manual mode", async () => {
    const { useCase, proxyCalls, audits } = makeDeps("offline", null)
    const out = await useCase.dialLead(makeAccess("operator"), { leadId: "lead-1" })

    expect(out.isValid).toBe(true)
    expect(proxyCalls).toEqual([
      { path: "agent/login", body: { campaign: 502, mode: "manual" } },
      { path: "agent/manual_call/enter", body: undefined },
      { path: "agent/manual_call/dial", body: { phone: "5511999998888" } },
    ])
    expect(audits).toEqual(["OPERATOR_CLICK_TO_CALL"])
    expect((out.result as { keepManualModeOnFinish: boolean }).keepManualModeOnFinish).toBe(true)
  })

  it("rejects click-to-call when operator is already on a call or on break", async () => {
    const onCall = makeDeps("on_call", 502)
    expect((await onCall.useCase.dialLead(makeAccess("operator"), { leadId: "lead-1" })).isValid).toBe(false)

    const onBreak = makeDeps("work_break", 502)
    expect((await onBreak.useCase.dialLead(makeAccess("operator"), { leadId: "lead-1" })).isValid).toBe(false)
  })
})
