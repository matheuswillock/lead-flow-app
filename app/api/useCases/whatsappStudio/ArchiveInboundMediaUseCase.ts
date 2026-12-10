import { Output } from "@/lib/output"
import type { IWhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import type { WhatsAppStudioMediaArchivePayload } from "@/lib/queues/whatsapp-studio-media-archive"
import { archiveInboundMedia } from "@/lib/whatsapp-studio/media-archive"

/**
 * Consumidor da fila de arquivamento de mídia. Saída válida = confirmar a mensagem da fila
 * (arquivada ou descartada de vez); saída inválida = falha transitória, a fila retenta.
 */
export class ArchiveInboundMediaUseCase {
  constructor(
    private readonly repository: Pick<IWhatsAppStudioRepository, "updateMessageMediaUrl"> = whatsAppStudioRepository,
    private readonly archive: typeof archiveInboundMedia = archiveInboundMedia,
  ) {}

  async execute(payload: WhatsAppStudioMediaArchivePayload): Promise<Output> {
    const outcome = await this.archive({
      teamId: payload.teamId,
      conversationId: payload.conversationId,
      sourceUrl: payload.sourceUrl,
      mimeType: payload.mimeType,
      fileName: payload.fileName,
    })

    if (outcome.status === "archived") {
      await this.repository.updateMessageMediaUrl(payload.teamId, payload.messageId, outcome.ref)
      return new Output(true, ["Mídia arquivada"], [], { archived: true })
    }

    if (outcome.status === "skipped") {
      // Permanente: a mensagem segue com o link da D-API; retentar não muda o resultado.
      return new Output(true, [`Mídia mantida no link da D-API: ${outcome.reason}`], [], { archived: false })
    }

    return new Output(false, [], [outcome.reason], null)
  }
}

export const archiveInboundMediaUseCase = new ArchiveInboundMediaUseCase()
