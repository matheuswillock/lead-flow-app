import type { ActivityType, LeadActivity } from "@prisma/client"
import type { IStudioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/IStudioMeetRepository"
import { createIdempotentLeadActivity } from "@/lib/lead-activities/createIdempotentLeadActivity"
import { Output } from "@/lib/output"

export type CreateLeadActivityFn = (input: {
  leadId: string
  type: ActivityType
  body: string
  sourceKey: string
  createdBy?: string | null
  payload?: Record<string, unknown>
}) => Promise<LeadActivity | null>

/**
 * Avalia se 100% das partes (posições 0..totalChunks-1) de uma gravação do Studio Meet
 * foram transcritas; somente quando todas estiverem concluídas, compila o texto por
 * `position` e registra a atividade única no card do lead.
 */
export class EvaluateAndCompileStudioMeetTranscriptionUseCase {
  constructor(
    private readonly repository: IStudioMeetRepository,
    private readonly createLeadActivity: CreateLeadActivityFn = createIdempotentLeadActivity,
  ) {}

  async execute(input: { roomId: string; recordingSessionId: string }): Promise<Output> {
    if (!input.roomId || !input.recordingSessionId) {
      return new Output(false, [], ["Sala ou sessão de gravação inválida."], null)
    }

    const room = await this.repository.findRoomById?.(input.roomId)
    if (!room) {
      return new Output(false, [], ["Sala não encontrada."], null)
    }

    const totalChunks = room.totalRecordingChunks ?? 0
    if (totalChunks <= 0) {
      return new Output(true, [], [], {
        compiled: false,
        reason: "awaiting_finalize",
      })
    }

    const chunks = (await this.repository.listRecordingChunks?.(
      room.id,
      input.recordingSessionId,
    )) ?? []

    const byPosition = new Map(chunks.map((chunk) => [chunk.position, chunk]))
    const orderedChunks = []

    for (let position = 0; position < totalChunks; position += 1) {
      const chunk = byPosition.get(position)
      if (!chunk) {
        return new Output(true, [], [], {
          compiled: false,
          reason: "missing_chunk",
          missingPosition: position,
        })
      }
      if (chunk.transcriptionStatus === "failed") {
        const reason =
          chunk.transcriptionError?.trim() ||
          `Falha ao transcrever o trecho ${position + 1} de ${totalChunks}.`
        await this.repository.updateRoomTranscription?.(room.id, {
          transcriptionStatus: "failed",
          transcriptionError: reason,
        })
        return new Output(true, [], [], {
          compiled: false,
          reason: "chunk_failed",
          failedPosition: position,
        })
      }
      if (chunk.transcriptionStatus !== "completed") {
        return new Output(true, [], [], {
          compiled: false,
          reason: "awaiting_chunks",
          pendingPosition: position,
        })
      }
      orderedChunks.push(chunk)
    }

    const compiledText = orderedChunks
      .map((chunk) => chunk.transcription?.trim() ?? "")
      .filter((text) => text.length > 0)
      .join("\n\n")

    const now = new Date()
    await this.repository.updateRoomTranscription?.(room.id, {
      transcriptionStatus: "completed",
      transcription: compiledText,
      transcriptionError: null,
      transcribedAt: now,
    })

    if (room.leadId && compiledText.length > 0) {
      const totalMinutes = room.durationMinutes + room.extendedMinutes
      const body = [
        `Transcrição automática da reunião "${room.title}" (${totalMinutes} min):`,
        "",
        compiledText,
      ].join("\n")

      await this.createLeadActivity({
        leadId: room.leadId,
        type: "meeting",
        sourceKey: `studio-meet:room:${room.id}:transcription`,
        createdBy: room.organizerProfileId,
        body,
        payload: {
          roomId: room.id,
          roomCode: room.code,
          recordingSessionId: input.recordingSessionId,
          chunkCount: totalChunks,
          transcriptionStatus: "completed",
        },
      })
    }

    return new Output(true, ["Transcrição compilada com sucesso."], [], {
      compiled: true,
      totalChunks,
      transcription: compiledText,
    })
  }
}
