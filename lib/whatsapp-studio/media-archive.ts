import { lookup as dnsLookup } from "node:dns/promises"
import { isIP } from "node:net"
import { STORAGE_BUCKETS, SupabaseStorageService } from "@/lib/supabase/storage"

const ARCHIVED_REF_PREFIX = "storage:"
const MAX_MEDIA_BYTES = 16 * 1024 * 1024
const DOWNLOAD_TIMEOUT_MS = 20_000
const MAX_REDIRECTS = 3
const SIGNED_URL_TTL_SECONDS = 60 * 60

/** Único host que aceitamos como origem da mídia; ele redireciona para a URL temporária. */
const DAPI_MEDIA_HOSTS: ReadonlySet<string> = new Set(["media.d-api.cloud"])

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>
type LookupFn = (hostname: string) => Promise<Array<{ address: string }>>

export interface ArchiveInboundMediaInput {
  teamId: string
  conversationId: string
  sourceUrl: string
  mimeType: string | null
  fileName: string | null
}

/** `skipped` = permanente (não adianta retentar); `failed` = transitório (retentar). */
export type ArchiveOutcome =
  | { status: "archived"; ref: string }
  | { status: "skipped"; reason: string }
  | { status: "failed"; reason: string }

export interface MediaArchiveDeps {
  fetchFn?: FetchFn
  lookup?: LookupFn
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

function isPrivateAddress(address: string): boolean {
  const mapped = address.toLowerCase().replace(/^::ffff:/, "")
  if (isIP(mapped) === 4) {
    const [a = 0, b = 0] = mapped.split(".").map(Number)
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    )
  }
  const v6 = address.toLowerCase()
  return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb")
}

/**
 * Só https e só hosts que resolvem para endereço público. Cada salto de redirecionamento
 * passa por aqui.
 * shortcut: a checagem de DNS e o fetch fazem resoluções separadas (janela de DNS rebinding);
 * fechar fixando o IP resolvido se o risco justificar.
 */
async function assertSafeUrl(
  rawUrl: string,
  lookup: LookupFn,
  options: { dapiHostOnly: boolean },
): Promise<URL | null> {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  if (url.protocol !== "https:" || url.username || url.password) return null
  if (options.dapiHostOnly && !DAPI_MEDIA_HOSTS.has(url.hostname)) return null

  if (isIP(url.hostname)) return isPrivateAddress(url.hostname) ? null : url

  const addresses = await lookup(url.hostname)
  if (addresses.length === 0 || addresses.some((entry) => isPrivateAddress(entry.address))) {
    return null
  }
  return url
}

async function readCapped(response: Response): Promise<Uint8Array<ArrayBuffer> | "too_large" | "empty"> {
  const reader = response.body?.getReader()
  if (!reader) return "empty"

  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_MEDIA_BYTES) {
      await reader.cancel().catch(() => undefined)
      return "too_large"
    }
    chunks.push(value)
  }
  if (total === 0) return "empty"

  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged
}

/** Segue os redirecionamentos manualmente, revalidando o destino a cada salto. */
async function fetchWithSafeRedirects(
  sourceUrl: string,
  fetchFn: FetchFn,
  lookup: LookupFn,
): Promise<Response | { blocked: string }> {
  let current = sourceUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const safe = await assertSafeUrl(current, lookup, { dapiHostOnly: hop === 0 })
    if (!safe) return { blocked: hop === 0 ? "origem não permitida" : "redirecionamento não permitido" }

    const response = await fetchFn(safe.toString(), {
      redirect: "manual",
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    })
    if (response.status < 300 || response.status >= 400) return response

    const location = response.headers.get("location")
    if (!location) return { blocked: "redirecionamento sem destino" }
    current = new URL(location, safe).toString()
  }
  return { blocked: "redirecionamentos demais" }
}

/**
 * Baixa a mídia recebida (o link `media.d-api.cloud` expira) e guarda no bucket privado do
 * WhatsApp. Nunca lança; devolve o resultado para o consumidor da fila decidir entre
 * confirmar (`archived` / `skipped`) e retentar (`failed`).
 */
export async function archiveInboundMedia(
  input: ArchiveInboundMediaInput,
  deps: MediaArchiveDeps = {},
): Promise<ArchiveOutcome> {
  const fetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init))
  const lookup =
    deps.lookup ?? ((hostname) => dnsLookup(hostname, { all: true }))
  const upload =
    deps.upload ??
    ((file, entityId, fileName) =>
      SupabaseStorageService.uploadFile(file, STORAGE_BUCKETS.WHATSAPP_MEDIA, entityId, fileName))

  try {
    const response = await fetchWithSafeRedirects(input.sourceUrl, fetchFn, lookup)
    if ("blocked" in response) return { status: "skipped", reason: response.blocked }

    if (response.status === 404 || response.status === 403 || response.status === 410) {
      return { status: "skipped", reason: `mídia indisponível (HTTP ${response.status})` }
    }
    if (!response.ok) return { status: "failed", reason: `download falhou (HTTP ${response.status})` }

    const declaredLength = Number(response.headers.get("content-length") ?? "0")
    if (declaredLength > MAX_MEDIA_BYTES) return { status: "skipped", reason: "mídia maior que 16 MB" }

    const bytes = await readCapped(response)
    if (bytes === "too_large") return { status: "skipped", reason: "mídia maior que 16 MB" }
    if (bytes === "empty") return { status: "skipped", reason: "mídia vazia" }

    const mime = stripMimeParams(input.mimeType ?? response.headers.get("content-type") ?? "")
    const fileName = input.fileName?.trim() || "media"
    const file = new File([bytes], fileName, { type: mime })

    const validation = SupabaseStorageService.validateFile(file, STORAGE_BUCKETS.WHATSAPP_MEDIA)
    if (!validation.isValid) {
      return { status: "skipped", reason: validation.error ?? "tipo de arquivo não permitido" }
    }

    const result = await upload(file, `${input.teamId}/${input.conversationId}`, fileName)
    return result.success && result.fileId
      ? { status: "archived", ref: `${ARCHIVED_REF_PREFIX}${result.fileId}` }
      : { status: "failed", reason: "upload para o bucket falhou" }
  } catch (error) {
    return { status: "failed", reason: error instanceof Error ? error.message : "erro desconhecido" }
  }
}

/**
 * Troca a referência `storage:<path>` por URL assinada. A referência só vale se o caminho
 * pertencer ao time e à conversa informados; qualquer outra coisa (inclusive `..`) vira
 * `null`, para um `storage:` forjado nunca assinar arquivo de outro tenant.
 * Links externos passam direto.
 */
export async function resolveMediaUrl(
  stored: string | null,
  scope: { teamId: string; conversationId: string },
  deps: Pick<MediaArchiveDeps, "sign"> = {},
): Promise<string | null> {
  if (!isArchivedMediaRef(stored)) return stored

  const path = stored.slice(ARCHIVED_REF_PREFIX.length)
  const expectedPrefix = `${scope.teamId}/${scope.conversationId}/`
  if (!path.startsWith(expectedPrefix) || path.split("/").includes("..")) return null

  const sign =
    deps.sign ??
    ((fileId, ttl) => SupabaseStorageService.createSignedUrl(fileId, STORAGE_BUCKETS.WHATSAPP_MEDIA, ttl))

  try {
    const result = await sign(path, SIGNED_URL_TTL_SECONDS)
    return result.success && result.signedUrl ? result.signedUrl : null
  } catch {
    return null
  }
}
