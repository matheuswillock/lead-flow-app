import { describe, expect, it } from "bun:test"
import { ArchiveInboundMediaUseCase } from "./ArchiveInboundMediaUseCase"

const payload = {
  teamId: "team-1",
  conversationId: "conv-1",
  messageId: "msg-1",
  sourceUrl: "https://media.d-api.cloud/v1/abc.jpg",
  mimeType: "image/jpeg",
  fileName: "foto.jpg",
}

function makeUseCase(outcome: Awaited<ReturnType<typeof import("@/lib/whatsapp-studio/media-archive").archiveInboundMedia>>) {
  const writes: Array<[string, string, string]> = []
  const useCase = new ArchiveInboundMediaUseCase(
    {
      updateMessageMediaUrl: async (teamId, messageId, mediaUrl) => {
        writes.push([teamId, messageId, mediaUrl])
      },
    },
    async () => outcome,
  )
  return { useCase, writes }
}

describe("ArchiveInboundMediaUseCase", () => {
  it("grava a referência do bucket na mensagem quando arquiva", async () => {
    const { useCase, writes } = makeUseCase({ status: "archived", ref: "storage:team-1/conv-1/x.jpg" })
    const output = await useCase.execute(payload)

    expect(output.isValid).toBe(true)
    expect(writes).toEqual([["team-1", "msg-1", "storage:team-1/conv-1/x.jpg"]])
  })

  it("confirma sem gravar quando o descarte é permanente", async () => {
    const { useCase, writes } = makeUseCase({ status: "skipped", reason: "mídia maior que 16 MB" })
    const output = await useCase.execute(payload)

    expect(output.isValid).toBe(true)
    expect(writes).toEqual([])
  })

  it("devolve saída inválida em falha transitória para a fila retentar", async () => {
    const { useCase, writes } = makeUseCase({ status: "failed", reason: "download falhou (HTTP 500)" })
    const output = await useCase.execute(payload)

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toEqual(["download falhou (HTTP 500)"])
    expect(writes).toEqual([])
  })
})
