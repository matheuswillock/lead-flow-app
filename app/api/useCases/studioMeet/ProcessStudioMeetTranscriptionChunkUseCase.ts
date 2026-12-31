import type { IStudioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import type { IAudioTranscriptionProvider } from "@/app/api/services/whatsappStudio/transcription/IAudioTranscriptionProvider"
import { whisperAudioTranscriptionProvider } from "@/app/api/services/whatsappStudio/transcription/WhisperAudioTranscriptionProvider"
import { Output } from "@/lib/output"
import type { StudioMeetTranscriptionQueueEnvelope } from "@/lib/queues/studio-meet-audio-transcription"
import { STORAGE_BUCKETS, SupabaseStorageService } from "@/lib/supabase/storage"
import { EvaluateAndCompileStudioMeetTranscriptionUseCase } from "./EvaluateAndCompileStudioMeetTranscriptionUseCase"

const MAX_AUDIO_CHUNK_BYTES = 24 * 1024 * 1024
const CHUNK_DOWNLOAD_TIMEOUT_MS = 30_000

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

async function downloadChunkBuffer(url: string, fetchImpl: FetchFn): Promise<Uint8Array | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), CHUNK_DOWNLOAD_TIMEOUT_MS)
  try {
    const response = await fetchImpl(url, { signal: controller.signal })
    if (!response.ok) return null
    const arrayBuffer = await response.arrayBuffer()
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_AUDIO_CHUNK_BYTES) {
      return null
    }
    return new Uint8Array(arrayBuffer)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export class ProcessStudioMeetTranscriptionChunkUseCase {
  constructor(
    private readonly repository: IStudioMeetRepository,
    private readonly transcriptionProvider: IAudioTranscriptionProvider = whisperAudioTranscriptionProvider,
    private readonly evaluateAndCompile: Pick<
      EvaluateAndCompileStudioMeetTranscriptionUseCase,
      "execute"
    > = new EvaluateAndCompileStudioMeetTranscriptionUseCase(repository),
    private readonly createSignedReadUrl: (
      path: string,
    ) => Promise<{ success: boolean; signedUrl?: string }> = (path) =>
      SupabaseStorageService.createSignedUrl(path, STORAGE_BUCKETS.STUDIO_MEET_RECORDINGS, 300),
    private readonly fetchImpl: FetchFn = fetch,
  ) {}

  async execute(envelope: StudioMeetTranscriptionQueueEnvelope): Promise<Output> {
    if (
      !envelope.roomId ||
      !envelope.chunkId ||
      !envelope.recordingSessionId ||
      !envelope.storagePath ||
      typeof envelope.position !== "number" ||
      envelope.position < 0
    ) {
      return new Output(false, [], ["Envelope de transcrição inválido."], null)
    }

    const chunk = await this.repository.findRecordingChunkById?.(envelope.chunkId)
    if (!chunk) {
      return new Output(false, [], ["Chunk de gravação não encontrado."], null)
    }

    if (chunk.transcriptionStatus === "completed") {
      await this.evaluateAndCompile.execute({
        roomId: envelope.roomId,
        recordingSessionId: envelope.recordingSessionId,
      })
      return new Output(true, [], [], { alreadyCompleted: true, position: envelope.position })
    }

    await this.repository.updateRecordingChunkTranscription?.(chunk.id, {
      transcriptionStatus: "processing",
      transcriptionError: null,
    })

    const signed = await this.createSignedReadUrl(envelope.storagePath)
    if (!signed.success || !signed.signedUrl) {
      const errorMessage = "Não foi possível gerar URL de leitura do chunk de áudio."
      await this.repository.updateRecordingChunkTranscription?.(chunk.id, {
        transcriptionStatus: "failed",
        transcriptionError: errorMessage,
      })
      return new Output(false, [], [errorMessage], null)
    }

    const audioBuffer = await downloadChunkBuffer(signed.signedUrl, this.fetchImpl)
    if (!audioBuffer) {
      const errorMessage = "Falha ao baixar chunk de áudio do Storage."
      await this.repository.updateRecordingChunkTranscription?.(chunk.id, {
        transcriptionStatus: "failed",
        transcriptionError: errorMessage,
      })
      return new Output(false, [], [errorMessage], null)
    }

    const extension = envelope.mimeType.includes("mp4") ? "m4a" : "webm"
    const result = await this.transcriptionProvider.transcribe({
      audioBuffer,
      mimeType: envelope.mimeType || "audio/webm",
      fileName: `studio-meet-${envelope.roomCode}-pos-${envelope.position}.${extension}`,
      language: "pt",
    })

    if (!result.ok) {
      await this.repository.updateRecordingChunkTranscription?.(chunk.id, {
        transcriptionStatus: result.retryable ? "pending" : "failed",
        transcriptionError: result.message,
      })
      if (!result.retryable) {
        await this.repository.updateRoomTranscription?.(envelope.roomId, {
          transcriptionStatus: "failed",
          transcriptionError: result.message,
        })
      }
      return new Output(false, [], [result.message], {
        retryable: result.retryable,
        position: envelope.position,
      })
    }

    await this.repository.updateRecordingChunkTranscription?.(chunk.id, {
      transcriptionStatus: "completed",
      transcription: result.text.trim(),
      transcriptionError: null,
    })

    const compilation = await this.evaluateAndCompile.execute({
      roomId: envelope.roomId,
      recordingSessionId: envelope.recordingSessionId,
    })

    return new Output(true, [], [], {
      position: envelope.position,
      compiled: (compilation.result as { compiled?: boolean } | null)?.compiled ?? false,
    })
  }
}
