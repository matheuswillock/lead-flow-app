import { describe, expect, it } from "bun:test"
import { hashDialerWebhookSecret } from "@/lib/dialer-provider/credential-cipher"
import { DialerWebhookUseCase } from "./DialerWebhookUseCase"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"

describe("DialerWebhookUseCase", () => {
  it("rejects unauthorized webhook secret", async () => {
    const repo = {
      findActiveProviderAccountByWebhookSecretHash: async () => null,
      listActiveProviderAccounts: async () => [],
    } as unknown as IDialerRepository

    const useCase = new DialerWebhookUseCase(
      repo,
      {} as IDialerProviderRuntimeService,
      async () => {},
      () => {},
      {},
    )
    const output = await useCase.validateAndNormalizeIngress({
      webhookSecret: "invalid-secret",
      rawPayload: {},
    })

    expect(output.isValid).toBe(false)
  })

  it("validates secret hash and normalizes supported call events", async () => {
    const secret = "valid-secret-123456"
    const repo = {
      findActiveProviderAccountByWebhookSecretHash: async () => ({
        id: "acc-1",
        providerKey: "mock",
        webhookSecretHash: hashDialerWebhookSecret(secret),
      }),
    } as unknown as IDialerRepository

    const runtime = {
      getProvider: () => ({
        normalizeWebhookPayload: () => ({
          event: "call-history-was-created",
          externalCallSid: "sid-1",
          externalCallId: "1",
          externalCampaignId: 500,
          externalAgentId: 77,
          phone: "5511999998888",
          direction: "MANUAL",
          status: "finished",
          qualificationId: 3,
          qualificationName: "Reunião Agendada",
          isDmc: true,
          isConversion: true,
          speakingSeconds: 125,
          startedAt: "2026-12-29T12:00:00Z",
          endedAt: "2026-12-29T12:02:05Z",
          rawOccurredAt: "2026-12-29T12:00:00Z",
        }),
      }),
    } as unknown as IDialerProviderRuntimeService

    const useCase = new DialerWebhookUseCase(repo, runtime, async () => {}, () => {}, {})
    const output = await useCase.validateAndNormalizeIngress({
      webhookSecret: secret,
      rawPayload: { "call-history-was-created": {} },
    })

    expect(output.isValid).toBe(true)
    expect((output.result as { ignored: boolean }).ignored).toBe(false)
  })

  it("deduplicates LeadActivity creation when call log already has leadActivityId", async () => {
    let createdActivities = 0
    const revalidatedTags: string[] = []

    const repo = {
      findTeamConfigByExternalCampaignId: async () => ({
        id: "tc-1",
        teamId: "team-1",
        providerAccountId: "acc-1",
      }),
      findSeatByExternalAgentId: async () => ({
        assignedProfileId: "prof-1",
        assignedTeamId: "team-1",
      }),
      findLeadByNormalizedPhoneInTeam: async () => ({ id: "lead-1" }),
      upsertCallLogFromWebhook: async () => ({
        id: "call-log-1",
        teamId: "team-1",
        leadId: "lead-1",
        leadActivityId: "existing-activity-1",
      }),
      createCallLeadActivity: async () => {
        createdActivities += 1
        return { id: "new-activity" }
      },
      attachLeadActivityToCallLog: async () => {},
      markLeadAsScheduledFromDialer: async () => {},
    } as unknown as IDialerRepository

    const useCase = new DialerWebhookUseCase(
      repo,
      {} as IDialerProviderRuntimeService,
      async () => {},
      (tag) => revalidatedTags.push(tag),
      {},
    )
    const output = await useCase.processWebhookEvent({
      providerAccountId: "acc-1",
      providerKey: "mock",
      event: {
        event: "call-history-was-created",
        externalCallSid: "sid-dup",
        externalCallId: "1",
        externalCampaignId: 500,
        externalAgentId: 77,
        phone: "5511999998888",
        direction: "MANUAL",
        status: "finished",
        qualificationId: 3,
        qualificationName: "Reunião Agendada",
        isDmc: true,
        isConversion: true,
        speakingSeconds: 120,
        startedAt: "2026-12-29T12:00:00Z",
        endedAt: "2026-12-29T12:02:00Z",
        rawOccurredAt: "2026-12-29T12:00:00Z",
      },
    })

    expect(output.isValid).toBe(true)
    expect(createdActivities).toBe(0)
    expect(revalidatedTags).toContain("team-performance:team-1")
  })
})
