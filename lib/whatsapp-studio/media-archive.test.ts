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

const publicLookup = async () => [{ address: "52.1.2.3" }]
const okUpload = async (): Promise<{ success: boolean; fileId?: string }> => ({
  success: true,
  fileId: "team-1/conv-1/x.jpg",
})

function bytesResponse(size: number, init: ResponseInit = { status: 200 }): Response {
  return new Response(new Uint8Array(size).fill(1), init)
}

describe("archiveInboundMedia", () => {
  it("segue o redirecionamento da D-API, sobe no bucket e devolve a referência storage:", async () => {
    const requested: string[] = []
    let uploaded = null as { type: string; entityId: string } | null

    const outcome = await archiveInboundMedia(baseInput, {
      lookup: publicLookup,
      fetchFn: async (url) => {
        requested.push(url)
        return requested.length === 1
          ? new Response(null, { status: 302, headers: { location: "https://s3.example.com/tmp/abc.jpg" } })
          : bytesResponse(3)
      },
      upload: async (file, entityId) => {
        uploaded = { type: file.type, entityId }
        return { success: true, fileId: "team-1/conv-1/x.jpg" }
      },
    })

    expect(outcome).toEqual({ status: "archived", ref: "storage:team-1/conv-1/x.jpg" })
    expect(requested).toEqual(["https://media.d-api.cloud/v1/abc.jpg", "https://s3.example.com/tmp/abc.jpg"])
    expect(uploaded).toEqual({ type: "image/jpeg", entityId: "team-1/conv-1" })
  })

  it("remove parâmetros do mime (audio/ogg; codecs=opus)", async () => {
    let type = ""
    await archiveInboundMedia(
      { ...baseInput, mimeType: "audio/ogg; codecs=opus", fileName: "a.ogg" },
      {
        lookup: publicLookup,
        fetchFn: async () => bytesResponse(1),
        upload: async (file) => {
          type = file.type
          return { success: true, fileId: "p" }
        },
      },
    )
    expect(type).toBe("audio/ogg")
  })

  it("recusa origem fora do host da D-API e destinos privados (SSRF)", async () => {
    let fetched = 0
    const fetchFn = async () => {
      fetched += 1
      return bytesResponse(1)
    }

    for (const sourceUrl of [
      "http://media.d-api.cloud/v1/a.jpg",
      "https://evil.example.com/a.jpg",
      "https://169.254.169.254/latest/meta-data",
      "https://user:pass@media.d-api.cloud/v1/a.jpg",
    ]) {
      const outcome = await archiveInboundMedia({ ...baseInput, sourceUrl }, { lookup: publicLookup, fetchFn, upload: okUpload })
      expect(outcome.status).toBe("skipped")
    }
    expect(fetched).toBe(0)

    const toPrivate = await archiveInboundMedia(baseInput, {
      lookup: publicLookup,
      fetchFn: async () =>
        new Response(null, { status: 302, headers: { location: "https://10.0.0.5/secret" } }),
      upload: okUpload,
    })
    expect(toPrivate).toEqual({ status: "skipped", reason: "redirecionamento não permitido" })

    const dnsToLoopback = await archiveInboundMedia(baseInput, {
      lookup: async () => [{ address: "127.0.0.1" }],
      fetchFn,
      upload: okUpload,
    })
    expect(dnsToLoopback.status).toBe("skipped")
    expect(fetched).toBe(0)
  })

  it("corta o download ao passar de 16 MB mesmo sem content-length (stream)", async () => {
    const oversized = bytesResponse(17 * 1024 * 1024)
    const outcome = await archiveInboundMedia(baseInput, {
      lookup: publicLookup,
      fetchFn: async () => oversized,
      upload: okUpload,
    })
    expect(outcome).toEqual({ status: "skipped", reason: "mídia maior que 16 MB" })
  })

  it("separa descarte permanente de falha transitória", async () => {
    const run = (fetchFn: () => Promise<Response>, upload = okUpload) =>
      archiveInboundMedia(baseInput, { lookup: publicLookup, fetchFn, upload })

    expect((await run(async () => new Response("", { status: 404 }))).status).toBe("skipped")
    expect((await run(async () => new Response("", { status: 500 }))).status).toBe("failed")
    expect(
      (
        await run(async () => {
          throw new Error("timeout")
        })
      ).status,
    ).toBe("failed")
    expect((await run(async () => bytesResponse(1), async () => ({ success: false }))).status).toBe("failed")
    expect(
      (await archiveInboundMedia(
        { ...baseInput, mimeType: "application/x-msdownload" },
        { lookup: publicLookup, fetchFn: async () => bytesResponse(1), upload: okUpload },
      )).status,
    ).toBe("skipped")
  })
})

describe("resolveMediaUrl", () => {
  const scope = { teamId: "team-1", conversationId: "conv-1" }
  const sign = async () => ({ success: true, signedUrl: "https://signed.example/x" })

  it("assina só referências do próprio time e conversa e deixa links externos intactos", async () => {
    expect(await resolveMediaUrl("storage:team-1/conv-1/x.jpg", scope, { sign })).toBe("https://signed.example/x")
    expect(await resolveMediaUrl("https://media.d-api.cloud/v1/a.jpg", scope, { sign })).toBe(
      "https://media.d-api.cloud/v1/a.jpg",
    )
    expect(await resolveMediaUrl(null, scope, { sign })).toBeNull()
    expect(await resolveMediaUrl("storage:team-1/conv-1/x.jpg", scope, { sign: async () => ({ success: false }) })).toBeNull()
    expect(isArchivedMediaRef("storage:p")).toBe(true)
  })

  it("não assina arquivo de outro time, de outra conversa nem com ..", async () => {
    let signed = 0
    const countingSign = async () => {
      signed += 1
      return { success: true, signedUrl: "https://signed.example/x" }
    }

    expect(await resolveMediaUrl("storage:team-2/conv-9/x.jpg", scope, { sign: countingSign })).toBeNull()
    expect(await resolveMediaUrl("storage:team-1/conv-2/x.jpg", scope, { sign: countingSign })).toBeNull()
    expect(await resolveMediaUrl("storage:team-1/conv-1/../../team-2/x.jpg", scope, { sign: countingSign })).toBeNull()
    expect(signed).toBe(0)
  })
})

describe("normalizeExternalMessageId", () => {
  it("iguala caixa e espaços para a deduplicação", () => {
    expect(normalizeExternalMessageId(" ac9831dda691236ba3ce4909a187b703 ")).toBe(
      "AC9831DDA691236BA3CE4909A187B703",
    )
  })
})
