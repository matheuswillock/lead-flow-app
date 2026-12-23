import type {
  AudioTranscriptionInput,
  AudioTranscriptionResult,
  IAudioTranscriptionProvider,
} from "./IAudioTranscriptionProvider"

const DEFAULT_MODEL = "Systran/faster-whisper-small"
const DEFAULT_TIMEOUT_MS = 45_000
const DEFAULT_LANGUAGE = "pt"

interface WhisperEnvConfig {
  baseUrl: string | null
  apiKey: string | null
  model: string
  timeoutMs: number
}

function readWhisperEnv(): WhisperEnvConfig {
  const baseUrl = process.env.WHISPER_BASE_URL?.trim().replace(/\/+$/, "") || null
  const apiKey = process.env.WHISPER_API_KEY?.trim() || null
  const model = process.env.WHISPER_MODEL?.trim() || DEFAULT_MODEL
  const rawTimeout = Number(process.env.WHISPER_TIMEOUT_MS)
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : DEFAULT_TIMEOUT_MS
  return { baseUrl, apiKey, model, timeoutMs }
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

/**
 * Provider HTTP compatível com a API `/v1/audio/transcriptions` (faster-whisper-server na VPS).
 */
export class WhisperAudioTranscriptionProvider implements IAudioTranscriptionProvider {
  constructor(
    private readonly readEnv: () => WhisperEnvConfig = readWhisperEnv,
    private readonly fetchImpl: FetchFn = fetch,
  ) {}

  async transcribe(input: AudioTranscriptionInput): Promise<AudioTranscriptionResult> {
    const startedAt = Date.now()
    const env = this.readEnv()

    if (!env.baseUrl) {
      return {
        ok: false,
        errorCode: "not_configured",
        message: "Serviço de transcrição Whisper não configurado (WHISPER_BASE_URL ausente).",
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
    const timer = setTimeout(() => controller.abort(), env.timeoutMs)

    try {
      const formData = new FormData()
      const arrayBuffer = new Uint8Array(input.audioBuffer).buffer
      const blob = new Blob([arrayBuffer], { type: input.mimeType || "audio/ogg" })
      formData.append("file", blob, input.fileName || "audio.ogg")
      formData.append("model", env.model)
      formData.append("language", input.language ?? DEFAULT_LANGUAGE)
      formData.append("response_format", "json")

      const headers: Record<string, string> = {}
      if (env.apiKey) {
        headers.Authorization = `Bearer ${env.apiKey}`
      }

      const response = await this.fetchImpl(`${env.baseUrl}/v1/audio/transcriptions`, {
        method: "POST",
        headers,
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
