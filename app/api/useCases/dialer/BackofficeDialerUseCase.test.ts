import { describe, expect, it } from "bun:test"
import { BackofficeDialerUseCase } from "./BackofficeDialerUseCase"
import type {
  DialerLicenseSeatRecord,
  DialerProviderAccountRecord,
  DialerTeamConfigRecord,
  IDialerRepository,
} from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import type { DialerRealtimeEvent } from "@/lib/dialer-provider/realtime-broadcast"

function makeFixtures() {
  const account: DialerProviderAccountRecord = {
    id: "acc-1",
    providerKey: "mock_dialer",
    accountLabel: "Conta Master",
    subdomain: "studio",
    sipDomain: "studio.local",
    sipWssUrl: null,
    encryptedMasterToken: "enc-master",
    encryptionKeyId: "primary",
    webhookSecretHash: null,
    isActive: true,
    maxSeats: 10,
    maxCampaigns: 5,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  const teamConfig: DialerTeamConfigRecord = {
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

  const seat: DialerLicenseSeatRecord = {
    id: "seat-1",
    providerAccountId: "acc-1",
    externalAgentId: 77,
    telephonyId: "9077",
    extensionNumber: "1077",
    encryptedExtensionPassword: "enc-pw",
    encryptionKeyId: "primary",
    status: "AVAILABLE",
    assignedTeamId: null,
    assignedProfileId: null,
    assignedAt: null,
    revokedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  const auditActions: string[] = []
  const providerCalls: string[] = []
  const broadcasts: DialerRealtimeEvent[] = []
  let currentSeat = { ...seat }

  const repository = {
    listProviderAccounts: async () => [account],
    findProviderAccountById: async (id: string) => (id === account.id ? account : null),
    countSeatsByStatus: async () => ({
      AVAILABLE: currentSeat.status === "AVAILABLE" ? 1 : 0,
      ASSIGNED: currentSeat.status === "ASSIGNED" ? 1 : 0,
      SUSPENDED: 0,
      REVOKED: currentSeat.status === "REVOKED" ? 1 : 0,
      total: 1,
    }),
    listTeamConfigs: async () => [teamConfig],
    findTeamConfigByTeamId: async (id: string) => (id === teamConfig.teamId ? teamConfig : null),
    setTeamConfigEnabled: async (_id: string, isEnabled: boolean) => ({
      ...teamConfig,
      isEnabled,
    }),
    listSeats: async () => [currentSeat],
    findSeatById: async (id: string) => (id === currentSeat.id ? currentSeat : null),
    isProfileMemberOfTeam: async () => true,
    claimAvailableSeatAtomic: async (input: { teamId: string; profileId: string; now: Date }) => {
      if (currentSeat.status !== "AVAILABLE") return false
      currentSeat = {
        ...currentSeat,
        status: "ASSIGNED",
        assignedTeamId: input.teamId,
        assignedProfileId: input.profileId,
        assignedAt: input.now,
      }
      return true
    },
    releaseOrRevokeSeat: async (input: { nextStatus: "AVAILABLE" | "REVOKED"; now: Date }) => {
      currentSeat = {
        ...currentSeat,
        status: input.nextStatus,
        assignedTeamId: null,
        assignedProfileId: null,
        assignedAt: null,
        revokedAt: input.nextStatus === "REVOKED" ? input.now : null,
      }
      return currentSeat
    },
    upsertExternalSeatFromSync: async () => currentSeat,
    createAuditLog: async (data: { action: string }) => {
      auditActions.push(data.action)
    },
  } as unknown as IDialerRepository

  const runtime = {
    getProvider: () => ({
      providerKey: "mock_dialer",
      listWebhooks: async () => [
        { id: 1, url: "https://studio.example/wh", active: false, events: ["call-was-connected"] },
      ],
      listExternalUsers: async () => [
        {
          externalAgentId: 77,
          name: "Agente 77",
          role: "agent",
          active: true,
          telephonyId: "9077",
          extensionNumber: "1077",
          extensionPassword: "pw12345678",
          webExtensionEnabled: true,
        },
      ],
      setWebExtensionEnabled: async (_c: unknown, agentId: number, enabled: boolean) => {
        providerCalls.push(`web_ext:${agentId}:${enabled}`)
      },
      assignAgentToCampaign: async (_c: unknown, campaignId: number, agentId: number) => {
        providerCalls.push(`assign:${campaignId}:${agentId}`)
      },
      forceAgentLogout: async (_c: unknown, agentId: number) => {
        providerCalls.push(`logout:${agentId}`)
      },
      removeAgentFromCampaign: async (_c: unknown, campaignId: number, agentId: number) => {
        providerCalls.push(`remove:${campaignId}:${agentId}`)
      },
    }),
    buildAccountCredentials: () => ({
      providerKey: "mock_dialer",
      subdomain: "studio",
      sipDomain: "studio.local",
      sipWssUrl: null,
      masterToken: "master-token",
    }),
    encryptSecret: (v: string) => ({ keyId: "primary", valueCiphertext: `enc:${v}` }),
    decryptSecret: (v: string) => v,
  } as unknown as IDialerProviderRuntimeService

  const useCase = new BackofficeDialerUseCase(
    repository,
    runtime,
    async (event) => {
      broadcasts.push(event)
    },
  )

  return { useCase, auditActions, providerCalls, broadcasts }
}

describe("BackofficeDialerUseCase", () => {
  it("flags inactive webhooks in overview (Fase 0 operational lesson)", async () => {
    const { useCase } = makeFixtures()
    const output = await useCase.getOverview()

    expect(output.isValid).toBe(true)
    const data = output.result as { hasInactiveWebhooks: boolean }
    expect(data.hasInactiveWebhooks).toBe(true)
  })

  it("assigns seat atomically and revokes seat forcing logout and realtime disconnect", async () => {
    const { useCase, auditActions, providerCalls, broadcasts } = makeFixtures()

    const assign = await useCase.assignSeat({
      seatId: "seat-1",
      teamId: "team-1",
      profileId: "profile-1",
      actorProfileId: "admin-1",
    })
    expect(assign.isValid).toBe(true)
    expect(providerCalls).toEqual(["web_ext:77:true", "assign:501:77", "assign:502:77"])
    expect(auditActions).toContain("SEAT_ASSIGNED")

    const revoke = await useCase.revokeSeat({
      seatId: "seat-1",
      actorProfileId: "admin-1",
      reason: "desligamento",
    })
    expect(revoke.isValid).toBe(true)
    expect(providerCalls).toContain("logout:77")
    expect(providerCalls).toContain("remove:501:77")
    expect(providerCalls).toContain("remove:502:77")
    expect(broadcasts[0]?.type).toBe("seat_revoked")
    expect(auditActions).toContain("SEAT_REVOKED")
  })

  it("toggles team kill switch and broadcasts toggle event", async () => {
    const { useCase, auditActions, broadcasts } = makeFixtures()
    const out = await useCase.toggleTeamDialer({
      teamId: "team-1",
      isEnabled: false,
      actorProfileId: "admin-1",
    })

    expect(out.isValid).toBe(true)
    expect((out.result as { isEnabled: boolean }).isEnabled).toBe(false)
    expect(auditActions).toContain("TEAM_DIALER_DISABLED")
    expect(broadcasts[0]?.type).toBe("team_dialer_toggled")
  })
})
