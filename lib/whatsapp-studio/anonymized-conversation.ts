import { STORAGE_BUCKETS } from "@/lib/supabase/storage"

/** Marcador gravado em `contactPhone` por `anonymize_studio_lead_leftovers` (migration de anonimização). */
export const ANONYMIZED_CONTACT_PREFIX = "anonimizado:"

const ARCHIVED_REF_PREFIX = "storage:"

/**
 * Caminho no bucket de mídia, só quando o arquivo é da própria conversa. `mediaUrl` pode vir do
 * cliente: sem conferir o prefixo, uma URL forjada apagaria o arquivo de outra conversa ou time.
 */
export function conversationMediaPath(message: {
  teamId: string
  conversationId: string
  mediaUrl: string
}): string | null {
  const path = storagePathOf(message.mediaUrl)
  const ownPrefix = `${message.teamId}/${message.conversationId}/`
  if (path === null || !path.startsWith(ownPrefix) || path.split("/").includes("..")) return null
  return path
}

function storagePathOf(mediaUrl: string): string | null {
  if (mediaUrl.startsWith(ARCHIVED_REF_PREFIX)) return mediaUrl.slice(ARCHIVED_REF_PREFIX.length)

  const marker = `/storage/v1/object/sign/${STORAGE_BUCKETS.WHATSAPP_MEDIA}/`
  const start = mediaUrl.indexOf(marker)
  if (start === -1) return null
  const encoded = mediaUrl.slice(start + marker.length).split("?")[0] ?? ""
  try {
    return decodeURIComponent(encoded)
  } catch {
    return null
  }
}
