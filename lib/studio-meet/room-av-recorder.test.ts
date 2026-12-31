import { afterEach, describe, expect, it } from "bun:test"
import { StudioMeetAvRecorder } from "./room-av-recorder"

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

function makeRecorder(onStateChange?: (s: { isRecording: boolean; uploadedChunks: number }) => void) {
  return new StudioMeetAvRecorder({
    teamId: "team-1",
    supabaseId: "supa-1",
    roomCode: "cs-1234",
    stageContainer: {} as HTMLElement,
    getAudioTracks: () => [],
    onStateChange,
  })
}

describe("StudioMeetAvRecorder", () => {
  it("não registra chunk nem incrementa contagem quando o PUT no Storage retorna erro HTTP", async () => {
    const calls: string[] = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push(`${init?.method ?? "GET"} ${url}`)
      if (url.endsWith("/recordings/chunk-url")) {
        return new Response(
          JSON.stringify({
            isValid: true,
            result: {
              video: { signedUrl: "https://storage.local/video-0", storagePath: "v0.webm" },
              audio: { signedUrl: "https://storage.local/audio-0", storagePath: "a0.webm" },
            },
          }),
          { status: 200 },
        )
      }
      if (url.includes("audio-0")) {
        return new Response("Forbidden", { status: 403 })
      }
      return new Response("OK", { status: 200 })
    }) as typeof fetch

    const states: Array<{ isRecording: boolean; uploadedChunks: number }> = []
    const recorder = makeRecorder((s) => states.push(s)) as unknown as {
      videoBlobs: BlobPart[]
      audioBlobs: BlobPart[]
      flushCurrentRecorders: (position: number) => Promise<void>
      uploadedChunks: number
    }

    recorder.videoBlobs = [new Uint8Array([1, 2, 3])]
    recorder.audioBlobs = [new Uint8Array([4, 5, 6])]

    await recorder.flushCurrentRecorders(0)

    expect(recorder.uploadedChunks).toBe(0)
    expect(calls.some((c) => c.endsWith("/recordings/chunks"))).toBe(false)
    expect(states).toHaveLength(0)
  })

  it("envia highestUploadedPosition + 1 como totalChunks ao finalizar mesmo após falha em chunk anterior", async () => {
    const finalizePayloads: Array<{ recordingSessionId: string; totalChunks: number }> = []

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith("/recordings/chunk-url")) {
        const body = JSON.parse(String(init?.body)) as { position: number }
        return new Response(
          JSON.stringify({
            isValid: true,
            result: {
              video: {
                signedUrl: `https://storage.local/video-${body.position}`,
                storagePath: `v${body.position}.webm`,
              },
              audio: {
                signedUrl: `https://storage.local/audio-${body.position}`,
                storagePath: `a${body.position}.webm`,
              },
            },
          }),
          { status: 200 },
        )
      }
      if (url.includes("audio-0")) {
        return new Response("Server Error", { status: 500 })
      }
      if (url.endsWith("/recordings/chunks")) {
        return new Response(JSON.stringify({ isValid: true }), { status: 200 })
      }
      if (url.endsWith("/recordings/finalize")) {
        finalizePayloads.push(JSON.parse(String(init?.body)))
        return new Response(JSON.stringify({ isValid: true }), { status: 200 })
      }
      return new Response("OK", { status: 200 })
    }) as typeof fetch

    const recorder = makeRecorder() as unknown as {
      videoBlobs: BlobPart[]
      audioBlobs: BlobPart[]
      currentPosition: number
      flushCurrentRecorders: (position: number) => Promise<void>
      stopAndFinalize: () => Promise<void>
    }

    // Chunk 0 falha no upload de áudio
    recorder.videoBlobs = [new Uint8Array([1])]
    recorder.audioBlobs = [new Uint8Array([2])]
    await recorder.flushCurrentRecorders(0)

    // Chunk 1 (final) tem sucesso
    recorder.currentPosition = 1
    recorder.videoBlobs = [new Uint8Array([3])]
    recorder.audioBlobs = [new Uint8Array([4])]
    await recorder.stopAndFinalize()

    expect(finalizePayloads).toHaveLength(1)
    expect(finalizePayloads[0].totalChunks).toBe(2)
  })
})
