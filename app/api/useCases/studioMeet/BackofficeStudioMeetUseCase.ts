import type { IStudioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import { Output } from "@/lib/output"
import {
  clampRecordingChunkDurationMinutes,
  clampRecordingRetentionDays,
  normalizeRecordingQualityPreset,
  STUDIO_MEET_DEFAULT_CHUNK_MINUTES,
  STUDIO_MEET_DEFAULT_RETENTION_DAYS,
} from "@/lib/studio-meet/recording-config"

function maskSecret(secret: string | null): { hasApiSecret: boolean; apiSecretPreview: string | null } {
  if (!secret || secret.trim().length === 0) {
    return { hasApiSecret: false, apiSecretPreview: null }
  }
  const trimmed = secret.trim()
  const suffix = trimmed.length > 4 ? trimmed.slice(-4) : "****"
  return { hasApiSecret: true, apiSecretPreview: `••••••••${suffix}` }
}

export class BackofficeStudioMeetUseCase {
  constructor(private readonly repository: IStudioMeetRepository) {}

  async getConfig(): Promise<Output> {
    const config = await this.repository.getBackofficeConfig()
    const masked = maskSecret(config?.apiSecret ?? null)

    return new Output(true, [], [], {
      livekitUrl: config?.livekitUrl ?? "",
      apiKey: config?.apiKey ?? "",
      hasApiSecret: masked.hasApiSecret,
      apiSecretPreview: masked.apiSecretPreview,
      recordingChunkDurationMinutes:
        config?.recordingChunkDurationMinutes ?? STUDIO_MEET_DEFAULT_CHUNK_MINUTES,
      recordingRetentionDays:
        config?.recordingRetentionDays ?? STUDIO_MEET_DEFAULT_RETENTION_DAYS,
      recordingQualityPreset: normalizeRecordingQualityPreset(config?.recordingQualityPreset),
      updatedAt: config?.updatedAt?.toISOString() ?? null,
    })
  }

  async updateConfig(input: {
    livekitUrl?: string | null
    apiKey?: string | null
    apiSecret?: string | null
    recordingChunkDurationMinutes?: number
    recordingRetentionDays?: number
    recordingQualityPreset?: string | null
    updatedByProfileId: string
  }): Promise<Output> {
    const existing = await this.repository.getBackofficeConfig()
    const livekitUrl = input.livekitUrl?.trim() || null
    const apiKey = input.apiKey?.trim() || null
    const apiSecret =
      input.apiSecret !== undefined && input.apiSecret !== null && input.apiSecret.trim().length > 0
        ? input.apiSecret.trim()
        : existing?.apiSecret ?? null

    if (livekitUrl && !livekitUrl.startsWith("wss://") && !livekitUrl.startsWith("ws://")) {
      return new Output(
        false,
        [],
        ["A URL do servidor LiveKit deve iniciar com wss:// ou ws://."],
        null,
      )
    }

    const recordingChunkDurationMinutes =
      input.recordingChunkDurationMinutes !== undefined
        ? clampRecordingChunkDurationMinutes(input.recordingChunkDurationMinutes)
        : existing?.recordingChunkDurationMinutes ?? STUDIO_MEET_DEFAULT_CHUNK_MINUTES

    const recordingRetentionDays =
      input.recordingRetentionDays !== undefined
        ? clampRecordingRetentionDays(input.recordingRetentionDays)
        : existing?.recordingRetentionDays ?? STUDIO_MEET_DEFAULT_RETENTION_DAYS

    const recordingQualityPreset =
      input.recordingQualityPreset !== undefined
        ? normalizeRecordingQualityPreset(input.recordingQualityPreset)
        : normalizeRecordingQualityPreset(existing?.recordingQualityPreset)

    const updated = await this.repository.upsertBackofficeConfig({
      livekitUrl,
      apiKey,
      apiSecret,
      recordingChunkDurationMinutes,
      recordingRetentionDays,
      recordingQualityPreset,
      updatedByProfileId: input.updatedByProfileId,
    })

    const masked = maskSecret(updated.apiSecret)

    return new Output(true, ["Configuração do Studio Meet salva com sucesso."], [], {
      livekitUrl: updated.livekitUrl ?? "",
      apiKey: updated.apiKey ?? "",
      hasApiSecret: masked.hasApiSecret,
      apiSecretPreview: masked.apiSecretPreview,
      recordingChunkDurationMinutes: updated.recordingChunkDurationMinutes,
      recordingRetentionDays: updated.recordingRetentionDays,
      recordingQualityPreset: normalizeRecordingQualityPreset(updated.recordingQualityPreset),
      updatedAt: updated.updatedAt?.toISOString() ?? null,
    })
  }

  async getMonitoring(): Promise<Output> {
    const summary = await this.repository.getMonitoringSummary()
    return new Output(true, [], [], { summary })
  }
}
