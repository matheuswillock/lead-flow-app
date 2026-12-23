import type { TeamMcpGrantItem } from "../services/mcpIntegrationService"

export const SCOPE_LABELS: Record<string, string> = {
  "leads:read": "Ver leads",
  "leads:write": "Editar leads",
  "meetings:read": "Ver agenda",
  "meetings:write": "Editar agenda",
  "simulator:read": "Simulador",
}

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

/** Permissões em palavras, sem repetir o mesmo rótulo. */
export function summarizeScopes(scopes: string[]): string {
  const labels = Array.from(new Set(scopes.map((scope) => SCOPE_LABELS[scope] ?? scope)))
  return labels.join(" · ")
}

/** Texto relativo ("há 2 horas"), ou "Ainda não usado" quando a conexão nunca foi usada. */
export function formatLastUsedRelative(iso: string | null, now: number = Date.now()): string {
  if (!iso) return "Ainda não usado"
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return "Último uso indisponível"
  const formatter = new Intl.RelativeTimeFormat("pt-BR", { numeric: "always" })
  const elapsed = Math.max(now - time, 0)
  if (elapsed < MINUTE_MS) return "agora mesmo"
  if (elapsed < HOUR_MS) return formatter.format(-Math.round(elapsed / MINUTE_MS), "minute")
  if (elapsed < DAY_MS) return formatter.format(-Math.round(elapsed / HOUR_MS), "hour")
  return formatter.format(-Math.round(elapsed / DAY_MS), "day")
}

/** Data e hora no formato brasileiro, no fuso do navegador: "17/12/2026 às 18:07". */
export function formatDateTimePtBr(iso: string | null): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  const day = date.toLocaleDateString("pt-BR")
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
  return `${day} às ${time}`
}

/** Último uso mais recente primeiro; conexões sem uso por último. */
export function sortGrantsByLastUse(grants: TeamMcpGrantItem[]): TeamMcpGrantItem[] {
  return [...grants].sort((a, b) => {
    if (a.lastUsedAt && b.lastUsedAt) return b.lastUsedAt.localeCompare(a.lastUsedAt)
    if (a.lastUsedAt) return -1
    if (b.lastUsedAt) return 1
    return b.createdAt.localeCompare(a.createdAt)
  })
}

/**
 * Uma só coluna de função: Manager, Backoffice, SDR ou Closer. Operador sem função de vendas cai em "Operador".
 * Dono da conta aparece como Manager, porque tem a mesma permissão de gestão.
 */
export function memberRoleLabel(grant: Pick<TeamMcpGrantItem, "memberRole" | "memberFunctions">): string {
  const role = (grant.memberRole ?? "").trim().toLowerCase()
  if (role === "manager") return "Manager"
  if (role === "backoffice") return "Backoffice"
  const functions = grant.memberFunctions ?? []
  if (functions.includes("SDR")) return "SDR"
  if (functions.includes("CLOSER")) return "Closer"
  return "Operador"
}

export function memberDisplayName(grant: TeamMcpGrantItem): string {
  return grant.profileName || grant.profileEmail || "Membro sem nome"
}

export function clientDisplayName(grant: TeamMcpGrantItem): string {
  return grant.clientName || grant.clientId
}
