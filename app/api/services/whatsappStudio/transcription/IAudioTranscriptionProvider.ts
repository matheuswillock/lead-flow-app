export type AudioTranscriptionErrorCode =
  | "not_configured"
  | "timeout"
  | "provider_error"
  | "invalid_audio"

export interface AudioTranscriptionInput {
  audioBuffer: Uint8Array
  fileName: string
  mimeType: string
  language?: string
}

export type AudioTranscriptionResult =
  | {
      ok: true
      text: string
      latencyMs: number
    }
  | {
      ok: false
      errorCode: AudioTranscriptionErrorCode
      message: string
      retryable: boolean
      latencyMs: number
      httpStatus?: number
    }

export interface IAudioTranscriptionProvider {
  transcribe(input: AudioTranscriptionInput): Promise<AudioTranscriptionResult>
}
