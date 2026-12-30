import { Output } from "@/lib/output"
import { backofficeBotHostRepository } from "@/app/api/infra/data/repositories/backofficeBot/BackofficeBotHostRepository"
import { studioBotHostAgentClient } from "@/app/api/services/backofficeBot/StudioBotHostAgentClient"
import type {
  BackofficeDapiConfigRecord,
  IWhatsAppStudioRepository,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import { resolveDApiWebhookSecrets } from "@/lib/whatsapp-studio/webhook-signature"
import {
  isWhisperEffortLevel,
  resolveWhisperEffortLevel,
  type WhisperEffortLevel,
} from "@/lib/whatsapp-studio/whisper-effort"

const DEFAULT_BASE_URL = "https://api.d-api.cloud"
const DEFAULT_WHISPER_BASE_URL = "https://whisper.corretorstudio.com"
const DEFAULT_WHISPER_MODEL = "Systran/faster-whisper-small"
const DEFAULT_WHISPER_TIMEOUT_MS = 45_000

type ConfigSource = "database" | "env" | "none"

export interface BackofficeDapiConfigDto {
  hasApiKey: boolean
  maskedApiKey: string | null
  baseUrl: string
  source: ConfigSource
  hasWebhookSecret: boolean
  maskedWebhookSecret: string | null
  webhookSecretSource: ConfigSource
  hasPreviousWebhookSecret: boolean
  audioRecordingEnabled: boolean
  audioRecordingTeams: Array<{ id: string; name: string }>
  audioTranscriptionEnabled: boolean
  audioTranscriptionTeams: Array<{ id: string; name: string }>
  audioTranscriptionUsers: Array<{ id: string; fullName: string | null; email: string }>
  whisperBaseUrl: string
  hasWhisperApiKey: boolean
  maskedWhisperApiKey: string | null
  whisperModel: string
  whisperEffort: WhisperEffortLevel
  whisperTimeoutMs: number
  updatedAt: string | null
}

interface DapiEnv {
  apiKey: string | null
  baseUrl: string | null
  webhookSecret: string | null
  webhookSecretPrevious: string | null
}

function maskToken(token: string): string {
  const trimmed = token.trim()
  if (trimmed.length <= 8) return "••••••••"
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`
}

function readProcessEnv(): DapiEnv {
  return {
    apiKey: process.env.DAPI_API_KEY?.trim() || null,
    baseUrl: process.env.DAPI_BASE_URL?.trim() || null,
    webhookSecret: process.env.DAPI_WEBHOOK_SECRET?.trim() || null,
    webhookSecretPrevious: process.env.DAPI_WEBHOOK_SECRET_PREVIOUS?.trim() || null,
  }
}

function resolveSource(dbValue: string | null, envValue: string | null): ConfigSource {
  if (dbValue) return "database"
  return envValue ? "env" : "none"
}

async function defaultRotateVpsWhisperToken(
  newApiKey: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const settings = await backofficeBotHostRepository.getOrCreateSettings()
  const baseUrl = settings.agentBaseUrl?.trim()
  const opsToken = process.env.BACKOFFICE_STUDIO_BOT_OPS_AGENT_TOKEN?.trim()
  if (!baseUrl || !opsToken) {
    return {
      ok: false,
      error:
        "Configure a URL do agente da VPS (Studio Bot → Ops) e BACKOFFICE_STUDIO_BOT_OPS_AGENT_TOKEN para rotacionar o token do Whisper na VPS.",
    }
  }
  const result = await studioBotHostAgentClient.rotateWhisperToken(baseUrl, opsToken, newApiKey)
  if (!result.ok) {
    return {
      ok: false,
      error: `Falha ao rotacionar o token Bearer do Whisper na VPS: ${result.error || "erro desconhecido"}`,
    }
  }
  return { ok: true }
}

export class BackofficeWhatsAppStudioConfigUseCase {
  constructor(
    private readonly repository: Pick<
      IWhatsAppStudioRepository,
      | "getBackofficeDapiConfig"
      | "findTeamsByIds"
      | "findProfilesByIds"
      | "searchProfilesByQuery"
      | "upsertBackofficeDapiConfig"
    > = whatsAppStudioRepository,
    private readonly readEnv: () => DapiEnv = readProcessEnv,
    private readonly rotateVpsWhisperToken: (
      newApiKey: string,
    ) => Promise<{ ok: true } | { ok: false; error: string }> = defaultRotateVpsWhisperToken,
  ) {}

  async getConfig(): Promise<Output> {
    const record = await this.repository.getBackofficeDapiConfig()
    return new Output(true, [], [], await this.toDto(record))
  }

  async searchUsers(query: string): Promise<Output> {
    const trimmed = query.trim()
    const users =
      trimmed.length >= 2 ? await this.repository.searchProfilesByQuery(trimmed) : []
    return new Output(true, [], [], { users })
  }

  /**
   * Segredos HMAC aceitos no webhook: o do Backoffice vale por campo e a env cobre o que faltar.
   * Erros de leitura propagam de propósito: falhar aberto desligaria a validação da assinatura.
   */
  async resolveWebhookSecrets(): Promise<string[]> {
    const record = await this.repository.getBackofficeDapiConfig()
    const env = this.readEnv()
    return resolveDApiWebhookSecrets(record, {
      DAPI_WEBHOOK_SECRET: env.webhookSecret ?? undefined,
      DAPI_WEBHOOK_SECRET_PREVIOUS: env.webhookSecretPrevious ?? undefined,
    })
  }

  async updateConfig(input: {
    apiKey?: string | null
    baseUrl?: string | null
    webhookSecret?: string | null
    clearPreviousWebhookSecret?: boolean
    audioRecordingEnabled?: boolean
    audioRecordingTeamIds?: string[]
    audioTranscriptionEnabled?: boolean
    audioTranscriptionTeamIds?: string[]
    audioTranscriptionUserIds?: string[]
    whisperBaseUrl?: string | null
    whisperApiKey?: string | null
    whisperModel?: string | null
    whisperEffort?: string | null
    whisperTimeoutMs?: number | null
    actorProfileId: string
  }): Promise<Output> {
    const baseUrl = (input.baseUrl?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "")
    const trimmedKey = typeof input.apiKey === "string" ? input.apiKey.trim() : undefined
    const trimmedSecret =
      typeof input.webhookSecret === "string" ? input.webhookSecret.trim() : undefined

    if (trimmedKey?.startsWith("pk_live_")) {
      return new Output(
        false,
        [],
        [
          "A chave pk_live_... é uma Publishable Key da API Oficial SaaS e não autentica a API REST. Copie a Chave da conta em Integrações → Chaves de API na D-API.",
        ],
        null,
      )
    }

    if (trimmedSecret?.startsWith("pk_live_")) {
      return new Output(
        false,
        [],
        [
          "O segredo do webhook não pode ser uma Publishable Key (pk_live_...). Copie o segredo whsec_... em Integrações → Webhooks na D-API.",
        ],
        null,
      )
    }

    const audioRecordingTeamIds = input.audioRecordingTeamIds
      ? [...new Set(input.audioRecordingTeamIds)]
      : undefined
    if (audioRecordingTeamIds) {
      const teams = await this.repository.findTeamsByIds(audioRecordingTeamIds)
      if (teams.length !== audioRecordingTeamIds.length) {
        return new Output(false, [], ["Um ou mais times informados não existem"], null)
      }
    }

    const audioTranscriptionTeamIds = input.audioTranscriptionTeamIds
      ? [...new Set(input.audioTranscriptionTeamIds)]
      : undefined
    if (audioTranscriptionTeamIds) {
      const teams = await this.repository.findTeamsByIds(audioTranscriptionTeamIds)
      if (teams.length !== audioTranscriptionTeamIds.length) {
        return new Output(false, [], ["Um ou mais times informados não existem"], null)
      }
    }

    const audioTranscriptionUserIds = input.audioTranscriptionUserIds
      ? [...new Set(input.audioTranscriptionUserIds)]
      : undefined
    if (audioTranscriptionUserIds) {
      const profiles = await this.repository.findProfilesByIds(audioTranscriptionUserIds)
      if (profiles.length !== audioTranscriptionUserIds.length) {
        return new Output(false, [], ["Um ou mais usuários informados não existem"], null)
      }
    }

    const secretChange = await this.resolveWebhookSecretChange(input)
    const trimmedWhisperBaseUrl =
      typeof input.whisperBaseUrl === "string"
        ? input.whisperBaseUrl.trim().replace(/\/+$/, "") || null
        : input.whisperBaseUrl
    const trimmedWhisperKey =
      typeof input.whisperApiKey === "string" ? input.whisperApiKey.trim() : undefined
    const trimmedWhisperModel =
      typeof input.whisperModel === "string" ? input.whisperModel.trim() || null : input.whisperModel
    const whisperEffort =
      input.whisperEffort !== undefined
        ? isWhisperEffortLevel(input.whisperEffort)
          ? input.whisperEffort
          : undefined
        : undefined
    if (input.whisperEffort !== undefined && !whisperEffort) {
      return new Output(false, [], ["Nível de esforço do Whisper inválido"], null)
    }

    if (trimmedWhisperKey) {
      const currentConfig = await this.repository.getBackofficeDapiConfig()
      if (currentConfig?.whisperApiKey?.trim() !== trimmedWhisperKey) {
        const rotation = await this.rotateVpsWhisperToken(trimmedWhisperKey)
        if (!rotation.ok) {
          return new Output(false, [], [rotation.error], null)
        }
      }
    }

    const saved = await this.repository.upsertBackofficeDapiConfig({
      ...(trimmedKey !== undefined ? { apiKey: trimmedKey || null } : {}),
      ...secretChange,
      ...(input.audioRecordingEnabled !== undefined
        ? { audioRecordingEnabled: input.audioRecordingEnabled }
        : {}),
      ...(audioRecordingTeamIds !== undefined ? { audioRecordingTeamIds } : {}),
      ...(input.audioTranscriptionEnabled !== undefined
        ? { audioTranscriptionEnabled: input.audioTranscriptionEnabled }
        : {}),
      ...(audioTranscriptionTeamIds !== undefined ? { audioTranscriptionTeamIds } : {}),
      ...(audioTranscriptionUserIds !== undefined ? { audioTranscriptionUserIds } : {}),
      ...(trimmedWhisperBaseUrl !== undefined ? { whisperBaseUrl: trimmedWhisperBaseUrl } : {}),
      ...(trimmedWhisperKey !== undefined ? { whisperApiKey: trimmedWhisperKey || null } : {}),
      ...(trimmedWhisperModel !== undefined ? { whisperModel: trimmedWhisperModel } : {}),
      ...(whisperEffort !== undefined ? { whisperEffort } : {}),
      ...(input.whisperTimeoutMs !== undefined
        ? { whisperTimeoutMs: input.whisperTimeoutMs }
        : {}),
      baseUrl,
      updatedByProfileId: input.actorProfileId,
    })

    return new Output(true, ["Configuração da D-API salva com sucesso"], [], await this.toDto(saved))
  }

  /**
   * Gravar um segredo novo rotaciona: o atual (do Backoffice ou, na falta dele, da env) vira o
   * "anterior" e continua aceito até alguém encerrar a rotação, porque a D-API invalida o antigo
   * ao gerar o novo e ainda pode haver envios em voo assinados com ele.
   */
  private async resolveWebhookSecretChange(input: {
    webhookSecret?: string | null
    clearPreviousWebhookSecret?: boolean
  }): Promise<{ webhookSecret?: string; webhookSecretPrevious?: string | null }> {
    const newSecret = input.webhookSecret?.trim()
    if (newSecret) {
      const stored = await this.repository.getBackofficeDapiConfig()
      const current = stored?.webhookSecret?.trim() || this.readEnv().webhookSecret
      if (current === newSecret) return {}
      return { webhookSecret: newSecret, ...(current ? { webhookSecretPrevious: current } : {}) }
    }
    return input.clearPreviousWebhookSecret ? { webhookSecretPrevious: null } : {}
  }

  private async toDto(record: BackofficeDapiConfigRecord | null): Promise<BackofficeDapiConfigDto> {
    const env = this.readEnv()
    const dbKey = record?.apiKey?.trim() || null
    const effectiveKey = dbKey ?? env.apiKey
    const dbSecret = record?.webhookSecret?.trim() || null
    const effectiveSecret = dbSecret ?? env.webhookSecret
    const audioRecordingTeamIds = record?.audioRecordingTeamIds ?? []
    const audioTranscriptionTeamIds = record?.audioTranscriptionTeamIds ?? []
    const audioTranscriptionUserIds = record?.audioTranscriptionUserIds ?? []

    return {
      hasApiKey: Boolean(effectiveKey),
      maskedApiKey: effectiveKey ? maskToken(effectiveKey) : null,
      baseUrl: record?.baseUrl || env.baseUrl || DEFAULT_BASE_URL,
      source: resolveSource(dbKey, env.apiKey),
      hasWebhookSecret: Boolean(effectiveSecret),
      maskedWebhookSecret: effectiveSecret ? maskToken(effectiveSecret) : null,
      webhookSecretSource: resolveSource(dbSecret, env.webhookSecret),
      hasPreviousWebhookSecret: Boolean(
        record?.webhookSecretPrevious?.trim() || env.webhookSecretPrevious,
      ),
      audioRecordingEnabled: record?.audioRecordingEnabled ?? false,
      audioRecordingTeams: await this.repository.findTeamsByIds(audioRecordingTeamIds),
      audioTranscriptionEnabled: record?.audioTranscriptionEnabled ?? false,
      audioTranscriptionTeams: await this.repository.findTeamsByIds(audioTranscriptionTeamIds),
      audioTranscriptionUsers: await this.repository.findProfilesByIds(audioTranscriptionUserIds),
      whisperBaseUrl: record?.whisperBaseUrl?.trim() || DEFAULT_WHISPER_BASE_URL,
      hasWhisperApiKey: Boolean(record?.whisperApiKey?.trim()),
      maskedWhisperApiKey: record?.whisperApiKey?.trim()
        ? maskToken(record.whisperApiKey)
        : null,
      whisperModel: record?.whisperModel?.trim() || DEFAULT_WHISPER_MODEL,
      whisperEffort: resolveWhisperEffortLevel(record?.whisperEffort),
      whisperTimeoutMs:
        record?.whisperTimeoutMs && record.whisperTimeoutMs > 0
          ? record.whisperTimeoutMs
          : DEFAULT_WHISPER_TIMEOUT_MS,
      updatedAt: record?.updatedAt ? record.updatedAt.toISOString() : null,
    }
  }
}

export const backofficeWhatsAppStudioConfigUseCase = new BackofficeWhatsAppStudioConfigUseCase()
