import { NextResponse } from "next/server"
import { getAbsoluteUrl } from "@/lib/metadata/share"
import { MCP_SCOPES } from "@/lib/mcp/scopes"

export async function GET() {
  const baseUrl = getAbsoluteUrl("/").replace(/\/+$/, "")
  const mcpEndpoint = `${baseUrl}/api/mcp`
  const protectedResource = `${baseUrl}/.well-known/oauth-protected-resource`
  const authServer = `${baseUrl}/.well-known/oauth-authorization-server`
  const llmPage = `${baseUrl}/llm`

  const content = [
    "# Corretor Studio — Plataforma CRM + Servidor MCP (OAuth 2.1)",
    "",
    "> Corretor Studio é um CRM e plataforma de gestão de leads, agenda e simulação de planos de saúde para corretores e equipes comerciais.",
    "",
    "## Servidor MCP (Model Context Protocol)",
    "",
    `- **Nome:** Corretor Studio MCP`,
    `- **Transporte:** Streamable HTTP (stateless)`,
    `- **Endpoint MCP:** ${mcpEndpoint}`,
    `- **Autenticação:** OAuth 2.1 com PKCE (S256) e Dynamic Client Registration (DCR)`,
    `- **Protected Resource Metadata:** ${protectedResource}`,
    `- **Authorization Server Metadata:** ${authServer}`,
    `- **Documentação humana:** ${llmPage}`,
    `- **Escopos suportados:** ${MCP_SCOPES.join(", ")}`,
    "",
    "## Tools disponíveis (v1)",
    "",
    "- `studio_list_my_teams`: Retorna o time autorizado no token OAuth atual.",
    "- `studio_create_lead`: Cria um novo lead no CRM do time.",
    "- `studio_get_lead`: Consulta status e detalhes de um lead por UUID.",
    "- `studio_update_lead`: Atualiza nome, e-mail ou telefone de um lead (use para registrar o e-mail antes de agendar).",
    "- `studio_delete_lead`: Move o lead para a lixeira por 30 dias e depois o apaga definitivamente. Limite de 5 exclusões em 5 minutos; ao atingi-lo, as exclusões ficam pausadas por 15 minutos (exige autorização explícita do usuário: confirmLeadCode igual ao código do lead; fica registrado na auditoria).",
    "- `studio_list_leads`: Lista leads do time com paginação e filtros.",
    "- `studio_list_available_slots`: Lista horários disponíveis na agenda para uma data.",
    "- `studio_list_meetings`: Lista agendamentos do time em um intervalo de datas.",
    "- `studio_schedule_meeting`: Agenda reunião para um lead. Exige e-mail no lead e closerId (de `studio_list_available_slots`) quando o lead não tem closer.",
    "- `studio_update_meeting`: Atualiza ou reagenda uma reunião já existente (sem agendamento, use `studio_schedule_meeting`).",
    "- `studio_cancel_meeting`: Cancela agendamento de um lead.",
    "- `studio_simulate_plans`: Simula planos de saúde por UF e faixas etárias.",
    "- `studio_search_plan_providers`: Busca hospitais e laboratórios credenciados.",
    "- `studio_get_plan_table_detail`: Consulta regras e rede credenciada de uma tabela.",
    "",
    "## Como conectar (Gemini / Antigravity, Claude, ChatGPT, Cursor)",
    "",
    `Aponte seu cliente MCP remoto para ${mcpEndpoint} (sem ponto final). O cliente descobrirá automaticamente os metadados OAuth 2.1 em ${protectedResource} e redirecionará para o consentimento por time.`,
    "",
  ].join("\n")

  return new NextResponse(content, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  })
}
