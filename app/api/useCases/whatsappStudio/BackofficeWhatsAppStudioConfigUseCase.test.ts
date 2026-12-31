import { describe, expect, it } from "bun:test"
import type { BackofficeDapiConfigRecord } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { BackofficeWhatsAppStudioConfigUseCase } from "./BackofficeWhatsAppStudioConfigUseCase"

type TestEnv = {
  apiKey: string | null
  baseUrl: string | null
  webhookSecret: string | null
  webhookSecretPrevious: string | null
}

const NO_ENV: TestEnv = { apiKey: null, baseUrl: null, webhookSecret: null, webhookSecretPrevious: null }

function record(overrides: Partial<BackofficeDapiConfigRecord> = {}): BackofficeDapiConfigRecord {
  return {
    apiKey: null,
    baseUrl: "https://api.d-api.cloud",
    webhookSecret: null,
    webhookSecretPrevious: null,
    audioRecordingEnabled: false,
    audioRecordingTeamIds: [],
    audioTranscriptionEnabled: false,
    audioTranscriptionTeamIds: [],
    audioTranscriptionUserIds: [],
    whisperBaseUrl: null,
    whisperApiKey: null,
    whisperModel: null,
    whisperTimeoutMs: null,
    updatedAt: new Date("2026-12-09T12:00:00Z"),
    ...overrides,
  }
}

function buildUseCase(options: {
  stored?: BackofficeDapiConfigRecord | null
  env?: Partial<TestEnv>
  onUpsert?: (input: Record<string, unknown>) => void
  findTeamIds?: (ids: string[]) => string[]
}) {
  const stored = options.stored === undefined ? null : options.stored
  return new BackofficeWhatsAppStudioConfigUseCase(
    {
      getBackofficeDapiConfig: async () => stored,
      findProfilesByIds: async () => [],
      searchProfilesByQuery: async () => [],
      upsertBackofficeDapiConfig: async (input) => {
        options.onUpsert?.(input)
        return record({
          apiKey: input.apiKey ?? stored?.apiKey ?? null,
          baseUrl: input.baseUrl,
          webhookSecret: input.webhookSecret ?? stored?.webhookSecret ?? null,
          webhookSecretPrevious:
            input.webhookSecretPrevious !== undefined
              ? input.webhookSecretPrevious
              : (stored?.webhookSecretPrevious ?? null),
          audioRecordingEnabled: input.audioRecordingEnabled ?? stored?.audioRecordingEnabled ?? false,
          audioRecordingTeamIds: input.audioRecordingTeamIds ?? stored?.audioRecordingTeamIds ?? [],
          updatedAt: new Date("2026-12-09T13:00:00Z"),
        })
      },
      findTeamsByIds: async (ids) =>
        (options.findTeamIds?.(ids) ?? ids).map((id) => ({ id, name: `Time ${id}` })),
    },
    () => ({ ...NO_ENV, ...options.env }),
  )
}

describe("BackofficeWhatsAppStudioConfigUseCase", () => {
  it("masks database apiKey and reports source=database", async () => {
    const output = await buildUseCase({
      stored: record({ apiKey: "dapi_super_secret_token_9876" }),
    }).getConfig()

    expect(output.isValid).toBe(true)
    const dto = output.result as Record<string, unknown>
    expect(dto.hasApiKey).toBe(true)
    expect(dto.maskedApiKey).toBe("dapi••••9876")
    expect(dto.source).toBe("database")
    expect(JSON.stringify(dto)).not.toContain("dapi_super_secret_token_9876")
  })

  it("falls back to env when database has no key", async () => {
    const output = await buildUseCase({ env: { apiKey: "env_token_abcd1234" } }).getConfig()
    const dto = output.result as Record<string, unknown>
    expect(dto.hasApiKey).toBe(true)
    expect(dto.source).toBe("env")
    expect(dto.maskedApiKey).toBe("env_••••1234")
  })

  it("returns audio recording teams with names and saves the global/team grants", async () => {
    let upserted: Record<string, unknown> = {}
    const useCase = buildUseCase({
      stored: record({ audioRecordingEnabled: false, audioRecordingTeamIds: ["team-1"] }),
      onUpsert: (input) => (upserted = input),
    })
    const before = (await useCase.getConfig()).result as Record<string, unknown>
    expect(before.audioRecordingEnabled).toBe(false)
    expect(before.audioRecordingTeams).toEqual([{ id: "team-1", name: "Time team-1" }])

    const output = await useCase.updateConfig({
      audioRecordingEnabled: true,
      audioRecordingTeamIds: ["team-2"],
      actorProfileId: "bo-1",
    })
    expect(output.isValid).toBe(true)
    expect(upserted.audioRecordingEnabled).toBe(true)
    expect(upserted.audioRecordingTeamIds).toEqual(["team-2"])
  })

  it("rejects team IDs that do not exist", async () => {
    const useCase = buildUseCase({
      findTeamIds: (ids) => ids.filter((id) => id !== "missing"),
    })
    const output = await useCase.updateConfig({
      audioRecordingTeamIds: ["team-1", "missing"],
      actorProfileId: "bo-1",
    })
    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("time")
  })

  it("saves new token and normalized baseUrl via updateConfig", async () => {
    let upserted: Record<string, unknown> = {}
    const output = await buildUseCase({ onUpsert: (input) => (upserted = input) }).updateConfig({
      apiKey: "dapi_new_key_4321",
      baseUrl: "https://api.d-api.cloud/",
      actorProfileId: "bo-1",
    })

    expect(output.isValid).toBe(true)
    expect(upserted.apiKey).toBe("dapi_new_key_4321")
    expect(upserted.baseUrl).toBe("https://api.d-api.cloud")
    expect("webhookSecret" in upserted).toBe(false)
  })

  it("rejects pk_live_ publishable key for apiKey and webhookSecret", async () => {
    let called = false
    const useCase = buildUseCase({
      onUpsert: () => {
        called = true
      },
    })

    const apiKeyOutput = await useCase.updateConfig({
      apiKey: "pk_live_1234567890",
      actorProfileId: "bo-1",
    })
    expect(apiKeyOutput.isValid).toBe(false)
    expect(apiKeyOutput.errorMessages[0]).toContain("pk_live_")

    const webhookOutput = await useCase.updateConfig({
      webhookSecret: "pk_live_1234567890",
      actorProfileId: "bo-1",
    })
    expect(webhookOutput.isValid).toBe(false)
    expect(webhookOutput.errorMessages[0]).toContain("pk_live_")
    expect(called).toBe(false)
  })

  describe("webhook secret", () => {
    it("masks the stored secret and never returns it", async () => {
      const output = await buildUseCase({
        stored: record({ webhookSecret: "whsec_supersecretvalue_wxyz" }),
      }).getConfig()
      const dto = output.result as Record<string, unknown>
      expect(dto.hasWebhookSecret).toBe(true)
      expect(dto.webhookSecretSource).toBe("database")
      expect(dto.maskedWebhookSecret).toBe("whse••••wxyz")
      expect(JSON.stringify(dto)).not.toContain("supersecretvalue")
    })

    it("reports env as the source when only the variable is set", async () => {
      const output = await buildUseCase({ env: { webhookSecret: "whsec_from_env_1234" } }).getConfig()
      const dto = output.result as Record<string, unknown>
      expect(dto.webhookSecretSource).toBe("env")
      expect(dto.hasWebhookSecret).toBe(true)
    })

    it("reports no secret when nothing is configured", async () => {
      const dto = (await buildUseCase({}).getConfig()).result as Record<string, unknown>
      expect(dto.hasWebhookSecret).toBe(false)
      expect(dto.webhookSecretSource).toBe("none")
      expect(dto.hasPreviousWebhookSecret).toBe(false)
    })

    it("saves the first secret without creating a previous one", async () => {
      let upserted: Record<string, unknown> = {}
      await buildUseCase({ onUpsert: (input) => (upserted = input) }).updateConfig({
        webhookSecret: "  whsec_first  ",
        actorProfileId: "bo-1",
      })
      expect(upserted.webhookSecret).toBe("whsec_first")
      expect("webhookSecretPrevious" in upserted).toBe(false)
    })

    it("rotates: the stored secret becomes the previous one", async () => {
      let upserted: Record<string, unknown> = {}
      const output = await buildUseCase({
        stored: record({ webhookSecret: "whsec_old" }),
        onUpsert: (input) => (upserted = input),
      }).updateConfig({ webhookSecret: "whsec_new", actorProfileId: "bo-1" })

      expect(upserted.webhookSecret).toBe("whsec_new")
      expect(upserted.webhookSecretPrevious).toBe("whsec_old")
      expect((output.result as Record<string, unknown>).hasPreviousWebhookSecret).toBe(true)
    })

    it("rotates from the env secret when nothing is stored yet", async () => {
      let upserted: Record<string, unknown> = {}
      await buildUseCase({
        env: { webhookSecret: "whsec_env" },
        onUpsert: (input) => (upserted = input),
      }).updateConfig({ webhookSecret: "whsec_new", actorProfileId: "bo-1" })
      expect(upserted.webhookSecretPrevious).toBe("whsec_env")
    })

    it("does not rotate when the same secret is sent again", async () => {
      let upserted: Record<string, unknown> = {}
      await buildUseCase({
        stored: record({ webhookSecret: "whsec_same" }),
        onUpsert: (input) => (upserted = input),
      }).updateConfig({ webhookSecret: "whsec_same", actorProfileId: "bo-1" })
      expect("webhookSecret" in upserted).toBe(false)
      expect("webhookSecretPrevious" in upserted).toBe(false)
    })

    it("ends the rotation by clearing only the previous secret", async () => {
      let upserted: Record<string, unknown> = {}
      await buildUseCase({
        stored: record({ webhookSecret: "whsec_new", webhookSecretPrevious: "whsec_old" }),
        onUpsert: (input) => (upserted = input),
      }).updateConfig({ clearPreviousWebhookSecret: true, actorProfileId: "bo-1" })
      expect(upserted.webhookSecretPrevious).toBeNull()
      expect("webhookSecret" in upserted).toBe(false)
    })

    it("resolves the accepted secrets: database wins, env is only a fallback", async () => {
      const env = { webhookSecret: "whsec_env", webhookSecretPrevious: "whsec_env_old" }
      expect(
        await buildUseCase({ stored: record({ webhookSecret: "whsec_db" }), env }).resolveWebhookSecrets(),
      ).toEqual(["whsec_db"])
      expect(await buildUseCase({ env }).resolveWebhookSecrets()).toEqual(["whsec_env", "whsec_env_old"])
      expect(await buildUseCase({}).resolveWebhookSecrets()).toEqual([])
    })

    it("fails closed when the database cannot be read", async () => {
      const useCase = new BackofficeWhatsAppStudioConfigUseCase(
        {
          getBackofficeDapiConfig: async () => {
            throw new Error("db down")
          },
          findTeamsByIds: async () => [],
          findProfilesByIds: async () => [],
          searchProfilesByQuery: async () => [],
          upsertBackofficeDapiConfig: async () => record(),
        },
        () => NO_ENV,
      )
      await expect(useCase.resolveWebhookSecrets()).rejects.toThrow("db down")
    })
  })

  describe("whisper bearer token rotation", () => {
    it("rotates token on VPS before persisting new whisperApiKey in Backoffice", async () => {
      const rotatedTokens: string[] = []
      let upserted: Record<string, unknown> = {}
      const useCase = new BackofficeWhatsAppStudioConfigUseCase(
        {
          getBackofficeDapiConfig: async () => record({ whisperApiKey: "old-whisper-token" }),
          findTeamsByIds: async () => [],
          findProfilesByIds: async () => [],
          searchProfilesByQuery: async () => [],
          upsertBackofficeDapiConfig: async (input) => {
            upserted = input
            return record({ whisperApiKey: input.whisperApiKey ?? null })
          },
        },
        () => NO_ENV,
        async (newApiKey) => {
          rotatedTokens.push(newApiKey)
          return { ok: true }
        },
      )

      const output = await useCase.updateConfig({
        whisperApiKey: "new-whisper-token-123456",
        actorProfileId: "bo-1",
      })

      expect(output.isValid).toBe(true)
      expect(rotatedTokens).toEqual(["new-whisper-token-123456"])
      expect(upserted.whisperApiKey).toBe("new-whisper-token-123456")
    })

    it("fails without updating DB when VPS rotation fails", async () => {
      let upsertCalled = false
      const useCase = new BackofficeWhatsAppStudioConfigUseCase(
        {
          getBackofficeDapiConfig: async () => record({ whisperApiKey: "old-whisper-token" }),
          findTeamsByIds: async () => [],
          findProfilesByIds: async () => [],
          searchProfilesByQuery: async () => [],
          upsertBackofficeDapiConfig: async () => {
            upsertCalled = true
            return record()
          },
        },
        () => NO_ENV,
        async () => ({ ok: false, error: "VPS indisponível" }),
      )

      const output = await useCase.updateConfig({
        whisperApiKey: "new-whisper-token-123456",
        actorProfileId: "bo-1",
      })

      expect(output.isValid).toBe(false)
      expect(output.errorMessages[0]).toContain("VPS indisponível")
      expect(upsertCalled).toBe(false)
    })
  })
})
