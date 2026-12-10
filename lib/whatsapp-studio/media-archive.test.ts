import { describe, expect, it } from "bun:test"
import { archiveInboundMedia, isArchivedMediaRef, resolveMediaUrl } from "./media-archive"
import { normalizeExternalMessageId } from "./message-id"

const baseInput = {
  teamId: "team-1",
  conversationId: "conv-1",
  sourceUrl: "https://media.d-api.cloud/v1/abc.jpg",
  mimeType: "image/jpeg",
  fileName: "foto.jpg",
}

describe("archiveInboundMedia", () => {
  it("baixa a mídia, sobe no bucket e devolve a referência storage:", async () => {
    let uploaded = null as { type: string; entityId: string } | null
    const ref = await archiveInboundMedia(baseInput, {
      fetchFn: async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }),
      upload: async (file, entityId) => {
        uploaded = { type: file.type, entityId }
        return { success: true, fileId: "team-1/conv-1/x.jpg" }
      },
    })

    expect(ref).toBe("storage:team-1/conv-1/x.jpg")
    expect(uploaded).toEqual({ type: "image/jpeg", entityId: "team-1/conv-1" })
  })

  it("remove parâmetros do mime (audio/ogg; codecs=opus)", async () => {
    let type = ""
    await archiveInboundMedia(
      { ...baseInput, mimeType: "audio/ogg; codecs=opus", fileName: "a.ogg" },
      {
        fetchFn: async () => new Response(new Uint8Array([1]), { status: 200 }),
        upload: async (file) => {
          type = file.type
          return { success: true, fileId: "p" }
        },
      },
    )
    expect(type).toBe("audio/ogg")
  })

  it("devolve null (mantém o link da D-API) em http, falha de download, mídia grande ou upload recusado", async () => {
    const ok = async () => new Response(new Uint8Array([1]), { status: 200 })
    const upload = async () => ({ success: true, fileId: "p" })

    expect(await archiveInboundMedia({ ...baseInput, sourceUrl: "http://x/y.jpg" }, { fetchFn: ok, upload })).toBeNull()
    expect(
      await archiveInboundMedia(baseInput, { fetchFn: async () => new Response("", { status: 500 }), upload }),
    ).toBeNull()
    expect(
      await archiveInboundMedia(baseInput, {
        fetchFn: async () =>
          new Response(new Uint8Array([1]), { status: 200, headers: { "content-length": String(17 * 1024 * 1024) } }),
        upload,
      }),
    ).toBeNull()
    expect(
      await archiveInboundMedia(baseInput, { fetchFn: ok, upload: async () => ({ success: false }) }),
    ).toBeNull()
    expect(
      await archiveInboundMedia(baseInput, {
        fetchFn: async () => {
          throw new Error("timeout")
        },
        upload,
      }),
    ).toBeNull()
  })
})

describe("resolveMediaUrl", () => {
  it("assina referências storage: e deixa links externos intactos", async () => {
    let signedPath = ""
    const sign = async (fileId: string) => {
      signedPath = fileId
      return { success: true, signedUrl: "https://signed.example/x" }
    }

    expect(await resolveMediaUrl("storage:team-1/conv-1/x.jpg", { sign })).toBe("https://signed.example/x")
    expect(signedPath).toBe("team-1/conv-1/x.jpg")
    expect(await resolveMediaUrl("https://media.d-api.cloud/v1/a.jpg", { sign })).toBe(
      "https://media.d-api.cloud/v1/a.jpg",
    )
    expect(await resolveMediaUrl(null, { sign })).toBeNull()
    expect(await resolveMediaUrl("storage:p", { sign: async () => ({ success: false }) })).toBeNull()
    expect(isArchivedMediaRef("storage:p")).toBe(true)
  })
})

describe("normalizeExternalMessageId", () => {
  it("iguala caixa e espaços para a deduplicação", () => {
    expect(normalizeExternalMessageId(" ac9831dda691236ba3ce4909a187b703 ")).toBe(
      "AC9831DDA691236BA3CE4909A187B703",
    )
  })
})
