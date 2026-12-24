import { describe, expect, it } from "bun:test"
import { WhisperAudioTranscriptionProvider } from "./WhisperAudioTranscriptionProvider"

describe("WhisperAudioTranscriptionProvider", () => {
  it("returns not_configured when Backoffice Whisper URL or token is missing", async () => {
    const provider = new WhisperAudioTranscriptionProvider(async () => ({
      baseUrl: null,
      apiKey: null,
      model: "Systran/faster-whisper-small",
      timeoutMs: 1000,
    }))

    const result = await provider.transcribe({
      audioBuffer: new Uint8Array([1, 2, 3]),
      fileName: "audio.ogg",
      mimeType: "audio/ogg",
    })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errorCode).toBe("not_configured")
      expect(result.retryable).toBe(false)
    }
  })

  it("posts multipart form-data with bearer token from Backoffice config", async () => {
    const captured: { url: string; auth: string | null } = { url: "", auth: null }
    const provider = new WhisperAudioTranscriptionProvider(
      async () => ({
        baseUrl: "https://whisper.corretorstudio.com",
        apiKey: "secret-token",
        model: "Systran/faster-whisper-small",
        timeoutMs: 5000,
      }),
      async (input, init) => {
        captured.url = String(input)
        captured.auth = (init?.headers as Record<string, string>)?.Authorization ?? null
        return new Response(JSON.stringify({ text: "  Olá, tudo bem?  " }), { status: 200 })
      },
    )

    const result = await provider.transcribe({
      audioBuffer: new Uint8Array([10, 20, 30]),
      fileName: "voice.ogg",
      mimeType: "audio/ogg",
    })

    expect(captured.url).toBe("https://whisper.corretorstudio.com/v1/audio/transcriptions")
    expect(captured.auth).toBe("Bearer secret-token")
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.text).toBe("Olá, tudo bem?")
    }
  })

  it("marks 5xx responses as retryable", async () => {
    const provider = new WhisperAudioTranscriptionProvider(
      async () => ({
        baseUrl: "https://whisper.corretorstudio.com",
        apiKey: "secret-token",
        model: "Systran/faster-whisper-small",
        timeoutMs: 5000,
      }),
      async () => new Response("busy", { status: 503 }),
    )

    const result = await provider.transcribe({
      audioBuffer: new Uint8Array([10, 20]),
      fileName: "voice.ogg",
      mimeType: "audio/ogg",
    })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errorCode).toBe("provider_error")
      expect(result.retryable).toBe(true)
      expect(result.httpStatus).toBe(503)
    }
  })
})
