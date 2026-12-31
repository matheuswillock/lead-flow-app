export const MCP_SCOPES = [
  "leads:read",
  "leads:write",
  "meetings:read",
  "meetings:write",
  "simulator:read",
  "dialer:read",
] as const

export type McpScope = (typeof MCP_SCOPES)[number]

export const DEFAULT_MCP_SCOPE_STRING = MCP_SCOPES.join(" ")

export const MCP_SCOPE_DESCRIPTIONS: Record<McpScope, { title: string; description: string }> = {
  "leads:read": {
    title: "Consultar leads do CRM",
    description: "Listar leads do time e visualizar status e detalhes.",
  },
  "leads:write": {
    title: "Criar, atualizar e excluir leads no CRM",
    description: "Cadastrar leads no funil do time, atualizar nome, e-mail e telefone, e excluir leads.",
  },
  "meetings:read": {
    title: "Consultar agenda e horários disponíveis",
    description: "Ver horários disponíveis e listar agendamentos do time.",
  },
  "meetings:write": {
    title: "Gerenciar agendamentos",
    description: "Agendar, atualizar e cancelar reuniões de leads.",
  },
  "simulator:read": {
    title: "Simular planos de saúde",
    description: "Consultar operadoras, tabelas e simular cotações de planos.",
  },
  "dialer:read": {
    title: "Consultar indicadores da discadora",
    description: "Consultar visão geral, operadores ao vivo, radar, ranking e ligações da discadora do time.",
  },
}

const VALID_SCOPE_SET = new Set<string>(MCP_SCOPES)

export function parseMcpScopes(scopeParam?: string | null): McpScope[] {
  if (!scopeParam || !scopeParam.trim()) {
    return [...MCP_SCOPES]
  }

  const unique = new Set<McpScope>()
  for (const token of scopeParam.trim().split(/\s+/)) {
    if (VALID_SCOPE_SET.has(token)) {
      unique.add(token as McpScope)
    }
  }

  return unique.size > 0 ? Array.from(unique) : [...MCP_SCOPES]
}

export function hasMcpScope(grantedScopes: readonly string[], required: McpScope): boolean {
  return grantedScopes.includes(required)
}
