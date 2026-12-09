import { Output } from "@/lib/output"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"

const DEFAULT_BASE_URL = "https://api.d-api.cloud"

export interface BackofficeDapiConfigDto {
  hasApiKey: boolean
  maskedApiKey: string | null
  baseUrl: string
  source: "database" | "env" | "none"
  updatedAt: string | null
}

function maskToken(token: string): string {
  const trimmed = token.trim()
  if (trimmed.length <= 8) return "••••••••"
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`
}

export class BackofficeWhatsAppStudioConfigUseCase {
  constructor(
    private readonly repository: Pick<
      IWhatsAppStudioRepository,
      "getBackofficeDapiConfig" | "upsertBackofficeDapiConfig"
    > = whatsAppStudioRepository,
    private readonly readEnv: () => { apiKey: string | null; baseUrl: string | null } = () => ({
      apiKey: process.env.DAPI_API_KEY?.trim() || null,
      baseUrl: process.env.DAPI_BASE_URL?.trim() || null,
    }),
  ) {}

  async getConfig(): Promise<Output> {
    const dbConfig = await this.repository.getBackofficeDapiConfig()
    const envConfig = this.readEnv()

    const dbKey = dbConfig?.apiKey?.trim() || null
    const effectiveKey = dbKey ?? envConfig.apiKey
    const source: BackofficeDapiConfigDto["source"] = dbKey
      ? "database"
      : envConfig.apiKey
        ? "env"
        : "none"

    const dto: BackofficeDapiConfigDto = {
      hasApiKey: Boolean(effectiveKey),
      maskedApiKey: effectiveKey ? maskToken(effectiveKey) : null,
      baseUrl: dbConfig?.baseUrl || envConfig.baseUrl || DEFAULT_BASE_URL,
      source,
      updatedAt: dbConfig?.updatedAt ? dbConfig.updatedAt.toISOString() : null,
    }

    return new Output(true, [], [], dto)
  }

  async updateConfig(input: {
    apiKey?: string | null
    baseUrl?: string | null
    actorProfileId: string
  }): Promise<Output> {
    const baseUrl = (input.baseUrl?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "")
    const trimmedKey = typeof input.apiKey === "string" ? input.apiKey.trim() : undefined

    const saved = await this.repository.upsertBackofficeDapiConfig({
      ...(trimmedKey !== undefined ? { apiKey: trimmedKey || null } : {}),
      baseUrl,
      updatedByProfileId: input.actorProfileId,
    })

    const envConfig = this.readEnv()
    const effectiveKey = saved.apiKey?.trim() || envConfig.apiKey
    const source: BackofficeDapiConfigDto["source"] = saved.apiKey?.trim()
      ? "database"
      : envConfig.apiKey
        ? "env"
        : "none"

    const dto: BackofficeDapiConfigDto = {
      hasApiKey: Boolean(effectiveKey),
      maskedApiKey: effectiveKey ? maskToken(effectiveKey) : null,
      baseUrl: saved.baseUrl,
      source,
      updatedAt: saved.updatedAt ? saved.updatedAt.toISOString() : null,
    }

    return new Output(true, ["Configuração da D-API salva com sucesso"], [], dto)
  }
}

export const backofficeWhatsAppStudioConfigUseCase = new BackofficeWhatsAppStudioConfigUseCase()
