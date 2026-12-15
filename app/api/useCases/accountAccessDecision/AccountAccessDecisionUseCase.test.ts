import { describe, expect, it, mock } from "bun:test"
import { AccountAccessDecisionUseCase } from "./AccountAccessDecisionUseCase"

const repository = {
  resolveProfileId: async () => "owner-1",
  resolveAccount: async () => ({
    billingOwnerId: "owner-1",
    // Acesso pausado só existe para cancelada ou banida: atraso vira carência e leitura, suspensa vira leitura (D30).
    subscriptionStatus: "canceled" as const,
    hasPermanentSubscription: false,
    isBanned: false,
  }),
}

describe("AccountAccessDecisionUseCase: suporte do backoffice", () => {
  const supportRepository = {
    resolveProfileId: async () => "manager-1",
    resolveAccount: async () => ({
      billingOwnerId: "owner-1",
      subscriptionStatus: null,
      hasPermanentSubscription: true,
      isBanned: false,
      isSupportAccess: true,
    }),
  }

  it("Manager do backoffice numa conta de cliente passa pelo bloqueio de cobrança", async () => {
    const output = await new AccountAccessDecisionUseCase(supportRepository).execute({
      profileId: "manager-1",
      teamId: "team-1",
    })

    expect(output.isValid).toBe(true)
    expect(output.result).toEqual({ state: "allowed" })
  })

  it("passa mesmo quando a conta do cliente está banida", async () => {
    const output = await new AccountAccessDecisionUseCase({
      ...supportRepository,
      resolveAccount: async () => ({
        billingOwnerId: "owner-1",
        subscriptionStatus: "canceled" as const,
        hasPermanentSubscription: false,
        isBanned: true,
        isSupportAccess: true,
      }),
    }).execute({ profileId: "manager-1", teamId: "team-1" })

    expect(output.result).toEqual({ state: "allowed" })
  })
})

describe("AccountAccessDecisionUseCase", () => {
  it("bloqueia imediatamente uma assinatura cancelada", async () => {
    const output = await new AccountAccessDecisionUseCase(repository).execute({
      profileId: "member-1",
    })

    expect(output.isValid).toBe(true)
    expect(output.result).toEqual({ state: "restricted", reason: "canceled", isBillingOwner: false })
  })

  it("assinatura suspensa vai para somente leitura e informa se é o master da cobrança", async () => {
    const output = await new AccountAccessDecisionUseCase({
      resolveProfileId: async () => "owner-1",
      resolveAccount: async () => ({
        billingOwnerId: "owner-1",
        subscriptionStatus: "suspended",
        hasPermanentSubscription: false,
        isBanned: false,
      }),
    }).execute({ profileId: "owner-1" })

    expect(output.result).toEqual({ state: "read_only", reason: "suspended", isBillingOwner: true })
  })

  it("prioriza banimento mesmo para assinatura permanente", async () => {
    const bannedRepository = {
      resolveProfileId: async () => "owner-1",
      resolveAccount: async () => ({
        billingOwnerId: "owner-1",
        subscriptionStatus: "active" as const,
        hasPermanentSubscription: true,
        isBanned: true,
      }),
    }

    const output = await new AccountAccessDecisionUseCase(bannedRepository).execute({
      profileId: "owner-1",
    })

    expect(output.result).toEqual({ state: "restricted", reason: "banned", isBillingOwner: true })
  })

  it("não usa o status legado quando existe assinatura moderna sem status", async () => {
    const noStatusRepository = {
      resolveProfileId: async () => "owner-1",
      resolveAccount: async () => ({
        billingOwnerId: "owner-1",
        subscriptionStatus: null,
        hasPermanentSubscription: false,
        isBanned: false,
      }),
    }

    const output = await new AccountAccessDecisionUseCase(noStatusRepository).execute({
      profileId: "owner-1",
    })

    expect(output.result).toEqual({ state: "restricted", reason: "subscription_unavailable", isBillingOwner: true })
  })

  it("mantém o time solicitado na resolução do master da cobrança", async () => {
    const resolveAccount = mock(async (input: { profileId: string; teamId?: string | null }) => ({
      billingOwnerId: input.teamId === "sponsored-team" ? "sponsored-owner" : "profile-owner",
      subscriptionStatus: "active",
      hasPermanentSubscription: false,
      isBanned: false,
    }))
    const repositoryWithTeamOwner = {
      resolveProfileId: async () => "profile-1",
      resolveAccount,
    }

    const output = await new AccountAccessDecisionUseCase(repositoryWithTeamOwner).execute({
      profileId: "sponsor-profile",
      teamId: "sponsored-team",
    })

    expect(output.isValid).toBe(true)
    expect(resolveAccount).toHaveBeenCalledWith({
      profileId: "sponsor-profile",
      teamId: "sponsored-team",
    })
  })
})
