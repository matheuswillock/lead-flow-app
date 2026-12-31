import { describe, expect, it } from "bun:test"
import { ProvisionDialerAccessUseCase } from "./ProvisionDialerAccessUseCase"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"

describe("ProvisionDialerAccessUseCase", () => {
  const baseTeamConfig = {
    id: "tc-1",
    teamId: "team-1",
    providerAccountId: "acc-1",
    externalTeamId: 10,
    encryptedSupervisorToken: "enc",
    encryptedAgentServiceToken: "enc",
    encryptionKeyId: "primary",
    externalCampaignIds: [99],
    displayName: "Alpha",
    isEnabled: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  const baseSeat = {
    id: "seat-1",
    providerAccountId: "acc-1",
    externalAgentId: 55,
    telephonyId: "9055",
    extensionNumber: "1055",
    encryptedExtensionPassword: "enc",
    encryptionKeyId: "primary",
    status: "AVAILABLE" as const,
    assignedTeamId: null,
    assignedProfileId: null,
    assignedAt: null,
    revokedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  it("auto-provisions an available seat when team has dialer enabled and campaign configured", async () => {
    const audits: string[] = []
    const repo = {
      findTeamConfigByTeamId: async () => baseTeamConfig,
      findAssignedSeatByProfile: async () => null,
      findFirstAvailableSeat: async () => baseSeat,
      claimAvailableSeatAtomic: async () => true,
      findProviderAccountById: async () => ({
        id: "acc-1",
        providerKey: "mock",
        subdomain: "studio",
        sipDomain: "studio.local",
        sipWssUrl: null,
        encryptedMasterToken: "enc",
        encryptionKeyId: "primary",
      }),
      createAuditLog: async (data: { action: string }) => {
        audits.push(data.action)
      },
    } as unknown as IDialerRepository

    const runtime = {
      getProvider: () => ({
        setWebExtensionEnabled: async () => {},
        assignAgentToCampaign: async () => {},
      }),
      buildAccountCredentials: () => ({}),
    } as unknown as IDialerProviderRuntimeService

    const useCase = new ProvisionDialerAccessUseCase(
      repo,
      runtime,
      undefined,
      async () => true,
    )
    const output = await useCase.provisionForTeamMember({
      teamId: "team-1",
      profileId: "prof-1",
      reason: "add_user",
    })

    expect(output.isValid).toBe(true)
    expect((output.result as { status: string }).status).toBe("assigned")
    expect(audits).toEqual(["AUTO_PROVISIONED"])
  })

  it("logs POOL_CAPACITY_ALERT when pool has no available seats without failing purchase", async () => {
    const audits: string[] = []
    const repo = {
      findTeamConfigByTeamId: async () => baseTeamConfig,
      findAssignedSeatByProfile: async () => null,
      findFirstAvailableSeat: async () => null,
      createAuditLog: async (data: { action: string }) => {
        audits.push(data.action)
      },
    } as unknown as IDialerRepository

    const useCase = new ProvisionDialerAccessUseCase(
      repo,
      {} as IDialerProviderRuntimeService,
      undefined,
      async () => true,
    )
    const output = await useCase.provisionForTeamMember({
      teamId: "team-1",
      profileId: "prof-1",
      reason: "add_user",
    })

    expect(output.isValid).toBe(true)
    expect((output.result as { status: string; reason: string }).status).toBe("capacity_alert")
    expect(audits).toEqual(["POOL_CAPACITY_ALERT"])
  })

  it("skips provisioning when feature is unavailable", async () => {
    const repo = {
      findTeamConfigByTeamId: async () => baseTeamConfig,
    } as unknown as IDialerRepository

    const useCase = new ProvisionDialerAccessUseCase(
      repo,
      {} as IDialerProviderRuntimeService,
      undefined,
      async () => false,
    )
    const output = await useCase.provisionForTeamMember({
      teamId: "team-1",
      profileId: "prof-1",
      reason: "add_user",
    })

    expect(output.isValid).toBe(true)
    expect((output.result as { status: string }).status).toBe("skipped")
  })
})
