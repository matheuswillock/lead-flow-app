import { describe, expect, it } from "bun:test"
import { BackofficeWhatsAppStudioConfigUseCase } from "./BackofficeWhatsAppStudioConfigUseCase"

describe("BackofficeWhatsAppStudioConfigUseCase", () => {
  it("masks database apiKey and reports source=database", async () => {
    const useCase = new BackofficeWhatsAppStudioConfigUseCase(
      {
        getBackofficeDapiConfig: async () => ({
          apiKey: "dapi_super_secret_token_9876",
          baseUrl: "https://api.d-api.cloud",
          updatedAt: new Date("2026-12-09T12:00:00Z"),
        }),
        upsertBackofficeDapiConfig: async () => ({
          apiKey: "dapi_super_secret_token_9876",
          baseUrl: "https://api.d-api.cloud",
          updatedAt: new Date("2026-12-09T12:00:00Z"),
        }),
      },
      () => ({ apiKey: null, baseUrl: null }),
    )

    const output = await useCase.getConfig()
    expect(output.isValid).toBe(true)
    const dto = output.result as Record<string, unknown>
    expect(dto.hasApiKey).toBe(true)
    expect(dto.maskedApiKey).toBe("dapi••••9876")
    expect(dto.source).toBe("database")
    expect(JSON.stringify(dto)).not.toContain("dapi_super_secret_token_9876")
  })

  it("falls back to env when database has no key", async () => {
    const useCase = new BackofficeWhatsAppStudioConfigUseCase(
      {
        getBackofficeDapiConfig: async () => null,
        upsertBackofficeDapiConfig: async () => ({
          apiKey: null,
          baseUrl: "https://api.d-api.cloud",
          updatedAt: null,
        }),
      },
      () => ({ apiKey: "env_token_abcd1234", baseUrl: null }),
    )

    const output = await useCase.getConfig()
    const dto = output.result as Record<string, unknown>
    expect(dto.hasApiKey).toBe(true)
    expect(dto.source).toBe("env")
    expect(dto.maskedApiKey).toBe("env_••••1234")
  })

  it("saves new token and normalized baseUrl via updateConfig", async () => {
    let savedKey: string | null | undefined
    let savedBase = ""
    const useCase = new BackofficeWhatsAppStudioConfigUseCase(
      {
        getBackofficeDapiConfig: async () => null,
        upsertBackofficeDapiConfig: async (input) => {
          savedKey = input.apiKey
          savedBase = input.baseUrl
          return {
            apiKey: input.apiKey ?? null,
            baseUrl: input.baseUrl,
            updatedAt: new Date("2026-12-09T13:00:00Z"),
          }
        },
      },
      () => ({ apiKey: null, baseUrl: null }),
    )

    const output = await useCase.updateConfig({
      apiKey: "dapi_new_key_4321",
      baseUrl: "https://api.d-api.cloud/",
      actorProfileId: "bo-1",
    })

    expect(output.isValid).toBe(true)
    expect(savedKey).toBe("dapi_new_key_4321")
    expect(savedBase).toBe("https://api.d-api.cloud")
  })
})
