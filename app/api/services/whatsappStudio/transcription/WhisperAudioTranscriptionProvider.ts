import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import {
  DEFAULT_WHISPER_EFFORT,
  resolveWhisperEffortLevel,
  resolveWhisperEffortParams,
  type WhisperEffortLevel,
} from "@/lib/whatsapp-studio/whisper-effort"
import type {
  AudioTranscriptionInput,
  AudioTranscriptionResult,
  IAudioTranscriptionProvider,
} from "./IAudioTranscriptionProvider"

const DEFAULT_MODEL = "Systran/faster-whisper-small"
const DEFAULT_TIMEOUT_MS = 45_000
const DEFAULT_LANGUAGE = "pt"

export interface WhisperServerConfig {
  baseUrl: string | null
  apiKey: string | null
  model: string
  effort?: WhisperEffortLevel
  timeoutMs: number
}

async function readWhisperConfigFromDatabase(): Promise<WhisperServerConfig> {
  const record = await whatsAppStudioRepository.getBackofficeDapiConfig()
  return {
    baseUrl: record?.whisperBaseUrl?.trim().replace(/\/+$/, "") || null,
    apiKey: record?.whisperApiKey?.trim() || null,
    model: record?.whisperModel?.trim() || DEFAULT_MODEL,
    effort: resolveWhisperEffortLevel(record?.whisperEffort),
    timeoutMs:
      record?.whisperTimeoutMs && record.whisperTimeoutMs > 0
        ? record.whisperTimeoutMs
        : DEFAULT_TIMEOUT_MS,
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

/**
 * Provider HTTP compatível com a API `/v1/audio/transcriptions` (faster-whisper-server na VPS).
 * Lê URL, Bearer token, modelo e timeout da configuração do Backoffice (sem env vars na Vercel).
 */
export class WhisperAudioTranscriptionProvider implements IAudioTranscriptionProvider {
  constructor(
    private readonly readConfig: () => Promise<WhisperServerConfig> = readWhisperConfigFromDatabase,
    private readonly fetchImpl: FetchFn = fetch,
  ) {}

  async transcribe(input: AudioTranscriptionInput): Promise<AudioTranscriptionResult> {
    const startedAt = Date.now()
    const config = await this.readConfig()

    if (!config.baseUrl || !config.apiKey) {
      return {
        ok: false,
        errorCode: "not_configured",
        message: "Servidor Whisper não configurado no Backoffice (URL ou token ausente).",
        retryable: false,
        latencyMs: Date.now() - startedAt,
      }
    }

    if (input.audioBuffer.byteLength === 0) {
      return {
        ok: false,
        errorCode: "invalid_audio",
        message: "Arquivo de áudio vazio.",
        retryable: false,
        latencyMs: Date.now() - startedAt,
      }
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), config.timeoutMs)

    try {
      const effortParams = resolveWhisperEffortParams(config.effort ?? DEFAULT_WHISPER_EFFORT)
      const formData = new FormData()
      const arrayBuffer = new Uint8Array(input.audioBuffer).buffer
      const blob = new Blob([arrayBuffer], { type: input.mimeType || "audio/ogg" })
      formData.append("file", blob, input.fileName || "audio.ogg")
      formData.append("model", config.model)
      formData.append("language", input.language ?? DEFAULT_LANGUAGE)
      formData.append("temperature", effortParams.temperature)
      formData.append("vad_filter", effortParams.vadFilter)
      formData.append("beam_size", String(effortParams.beamSize))
      formData.append("response_format", "json")

      const response = await this.fetchImpl(`${config.baseUrl}/v1/audio/transcriptions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: formData,
        signal: controller.signal,
      })

      const latencyMs = Date.now() - startedAt
      if (!response.ok) {
        return {
          ok: false,
          errorCode: "provider_error",
          message: `Falha ao transcrever áudio no servidor Whisper (HTTP ${response.status}).`,
          retryable: isRetryableStatus(response.status),
          latencyMs,
          httpStatus: response.status,
        }
      }

      const payload = (await response.json().catch(() => null)) as { text?: unknown } | null
      const text = typeof payload?.text === "string" ? payload.text.trim() : ""
      if (!text) {
        return {
          ok: false,
          errorCode: "provider_error",
          message: "O áudio não produziu texto transcrito.",
          retryable: false,
          latencyMs,
        }
      }

      return { ok: true, text, latencyMs }
    } catch (error) {
      const latencyMs = Date.now() - startedAt
      const isTimeout = error instanceof Error && error.name === "AbortError"
      return {
        ok: false,
        errorCode: isTimeout ? "timeout" : "provider_error",
        message: isTimeout
          ? "Tempo limite excedido ao aguardar transcrição do servidor Whisper."
          : "Erro de comunicação com o servidor Whisper.",
        retryable: true,
        latencyMs,
      }
    } finally {
      clearTimeout(timer)
    }
  }
}

export const whisperAudioTranscriptionProvider = new WhisperAudioTranscriptionProvider()
