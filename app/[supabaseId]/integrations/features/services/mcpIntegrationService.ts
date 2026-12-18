import { API_CLIENT_BASE } from "@/lib/route-map"

export type TeamMcpGrantItem = {
  id: string
  clientId: string
  clientName?: string
  profileName?: string | null
  profileEmail?: string | null
  scopes: string[]
  lastUsedAt: string | null
  createdAt: string
  /** Papel do membro no time: manager, backoffice ou operator. */
  memberRole?: string | null
  /** Funções do membro no time: SDR ou CLOSER. */
  memberFunctions?: string[]
}

export async function listTeamMcpGrants(): Promise<{
  ok: boolean
  grants: TeamMcpGrantItem[]
  error?: string
  /** Operador ou backoffice: o servidor só libera a lista para dono da conta e manager. */
  forbidden?: boolean
}> {
  const res = await fetch(`${API_CLIENT_BASE}/integrations/mcp`, {
    method: "GET",
    cache: "no-store",
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    return {
      ok: false,
      grants: [],
      error: data?.errorMessages?.join(" ") || "Não foi possível carregar as conexões MCP.",
      forbidden: res.status === 403,
    }
  }

  return {
    ok: true,
    grants: Array.isArray(data?.result?.grants) ? data.result.grants : [],
  }
}

export async function revokeTeamMcpGrant(grantId: string): Promise<{
  ok: boolean
  error?: string
}> {
  const res = await fetch(`${API_CLIENT_BASE}/integrations/mcp`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ grantId }),
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    return {
      ok: false,
      error: data?.errorMessages?.join(" ") || "Não foi possível revogar a conexão MCP.",
    }
  }

  return { ok: true }
}
