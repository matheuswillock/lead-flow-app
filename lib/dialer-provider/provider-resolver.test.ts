import { describe, expect, it } from "bun:test"
import type { IDialerProvider } from "./contracts"
import { createDialerProviderResolver } from "./provider-resolver"

function createFakeProvider(providerKey: string): IDialerProvider {
  return {
    providerKey,
    checkAccountHealth: async () => ({
      ok: true,
      companyDomain: "fake",
      maxAgentsLogin: 10,
      pabxEnabled: true,
      rateLimitLimit: 1000,
      rateLimitRemaining: 999,
    }),
    listExternalUsers: async () => [],
    getExternalUser: async () => {
      throw new Error("not implemented")
    },
    setWebExtensionEnabled: async () => {},
    forceAgentLogout: async () => {},
    listTeams: async () => [],
    createTeam: async (_a, name) => ({ externalTeamId: 1, name }),
    listCampaigns: async () => [],
    createCampaign: async (_c, input) => ({
      id: 1,
      name: input.name,
      allowsManual: input.allowsManual,
      exitManualMode: false,
      callMode: input.allowsManual ? "manual" : "predictive",
      paused: false,
      isOnActiveTime: true,
      isPredictive: input.isPredictive,
      acwTimeout: input.acwTimeout ?? 30,
    }),
    updateCampaign: async (_c, id, input) => ({
      id,
      name: input.name ?? "Campanha",
      allowsManual: input.allowsManual ?? true,
      exitManualMode: false,
      callMode: "manual",
      paused: input.paused ?? false,
      isOnActiveTime: true,
      isPredictive: false,
      acwTimeout: input.acwTimeout ?? 30,
    }),
    assignAgentToCampaign: async () => {},
    removeAgentFromCampaign: async () => {},
    listWebhooks: async () => [],
    upsertWebhook: async (_a, input) => ({
      id: 1,
      url: input.url,
      active: input.active,
      events: input.events,
    }),
    getAgentStatus: async (_c, externalAgentId) => ({
      externalAgentId,
      state: "idle",
      campaignId: null,
      callId: null,
      callSid: null,
      startedAt: null,
      rawStatus: null,
    }),
    listLiveAgents: async () => [],
    listLists: async () => [],
    listQualifications: async () => [],
    executeAgentAction: async () => ({}) as never,
    getRecordingUrl: async () => ({ url: "https://example.com/audio.mp3" }),
    buildSipRegistrationConfig: (input) => ({
      wssUrl: input.sipWssUrl ?? "wss://mock.local",
      sipUri: `sip:${input.telephonyId}@${input.sipDomain}`,
      telephonyId: input.telephonyId,
      extensionNumber: input.extensionNumber,
      extensionPassword: input.extensionPassword,
      registerExpiresSeconds: 30,
      sessionTimers: false,
      noAnswerTimeoutSeconds: 60,
      iceServers: [],
    }),
    normalizeWebhookPayload: () => null,
  }
}

describe("createDialerProviderResolver", () => {
  it("resolves alternate provider keys agnostically (MOCK_DIALER)", () => {
    const resolve = createDialerProviderResolver({
      mock_dialer: () => createFakeProvider("MOCK_DIALER"),
    })

    const provider = resolve("MOCK_DIALER")
    expect(provider.providerKey).toBe("MOCK_DIALER")
  })

  it("throws a clear error for unsupported provider keys", () => {
    const resolve = createDialerProviderResolver({
      mock_dialer: () => createFakeProvider("MOCK_DIALER"),
    })

    expect(() => resolve("unknown_provider")).toThrow(/não suportado/i)
  })
})
