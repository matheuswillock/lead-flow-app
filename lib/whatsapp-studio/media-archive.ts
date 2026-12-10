import { STORAGE_BUCKETS, SupabaseStorageService } from "@/lib/supabase/storage"

const ARCHIVED_REF_PREFIX = "storage:"
const MAX_MEDIA_BYTES = 16 * 1024 * 1024
const DOWNLOAD_TIMEOUT_MS = 10_000
const SIGNED_URL_TTL_SECONDS = 60 * 60

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

export interface ArchiveInboundMediaInput {
  teamId: string
  conversationId: string
  sourceUrl: string
  mimeType: string | null
  fileName: string | null
}

export interface MediaArchiveDeps {
  fetchFn?: FetchFn
  upload?: (
    file: File,
    entityId: string,
    fileName: string,
  ) => Promise<{ success: boolean; fileId?: string }>
  sign?: (fileId: string, ttlSeconds: number) => Promise<{ success: boolean; signedUrl?: string }>
}

export function isArchivedMediaRef(value: string | null | undefined): value is string {
  return typeof value === "string" && value.startsWith(ARCHIVED_REF_PREFIX)
}

function stripMimeParams(mime: string): string {
  return (mime.split(";")[0] ?? "").trim().toLowerCase()
}

/**
 * Baixa a mídia recebida (o link `media.d-api.cloud` expira) e guarda no bucket privado do
 * WhatsApp. Devolve a referência `storage:<path>` ou `null` se qualquer etapa falhar; nesse
 * caso o chamador mantém o link original da D-API.
 * shortcut: download dentro da requisição do webhook (timeout 10s), mover para fila se
 * o volume de mídia pesada crescer.
 */
export async function archiveInboundMedia(
  input: ArchiveInboundMediaInput,
  deps: MediaArchiveDeps = {},
): Promise<string | null> {
  if (!input.sourceUrl.startsWith("https://")) return null

  const fetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init))
  const upload =
    deps.upload ??
    ((file, entityId, fileName) =>
      SupabaseStorageService.uploadFile(file, STORAGE_BUCKETS.WHATSAPP_MEDIA, entityId, fileName))

  try {
    const response = await fetchFn(input.sourceUrl, {
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    })
    if (!response.ok) return null

    const declaredLength = Number(response.headers.get("content-length") ?? "0")
    if (declaredLength > MAX_MEDIA_BYTES) return null

    const bytes = await response.arrayBuffer()
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_BYTES) return null

    const mime = stripMimeParams(input.mimeType ?? response.headers.get("content-type") ?? "")
    const fileName = input.fileName?.trim() || "media"
    const file = new File([bytes], fileName, { type: mime })

    const result = await upload(file, `${input.teamId}/${input.conversationId}`, fileName)
    return result.success && result.fileId ? `${ARCHIVED_REF_PREFIX}${result.fileId}` : null
  } catch {
    return null
  }
}

/** Troca a referência `storage:<path>` por uma URL assinada; links externos passam direto. */
export async function resolveMediaUrl(
  stored: string | null,
  deps: Pick<MediaArchiveDeps, "sign"> = {},
): Promise<string | null> {
  if (!isArchivedMediaRef(stored)) return stored

  const sign =
    deps.sign ??
    ((fileId, ttl) => SupabaseStorageService.createSignedUrl(fileId, STORAGE_BUCKETS.WHATSAPP_MEDIA, ttl))

  try {
    const result = await sign(stored.slice(ARCHIVED_REF_PREFIX.length), SIGNED_URL_TTL_SECONDS)
    return result.success && result.signedUrl ? result.signedUrl : null
  } catch {
    return null
  }
}
