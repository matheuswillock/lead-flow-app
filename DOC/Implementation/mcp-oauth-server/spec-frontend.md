# SPEC Frontend — MCP Corretor Studio (OAuth 2.1)

Documentação relacionada: [01-feature.md](./01-feature.md), [spec-backend.md](./spec-backend.md), [02-frontend.md](./02-frontend.md), [04-progresso.md](./04-progresso.md) e [05-decisoes.md](./05-decisoes.md).

## Índice de telas

| Tela / componente | Rota / localização | Estado |
| --- | --- | --- |
| Consentimento OAuth MCP | `app/oauth/mcp/consent/page.tsx` | Não iniciado |
| Card Conexão MCP em Integrações | `app/[supabaseId]/integrations/` (`McpIntegration.tsx` + `IntegrationsContainer.tsx`) | Não iniciado |

> Nota (`screen-design-gate`): antes de escrever JSX para qualquer uma das duas telas, criar e aprovar o briefing de design em `DOC/Implementation/mcp-oauth-server/design/<tela>.md`.

---

## Tela 1 — Consentimento OAuth MCP (`/oauth/mcp/consent`)

- **Onde:** `app/oauth/mcp/consent/page.tsx` (e componentes locais da feature).
- **Objetivo:** Autenticar o usuário via Supabase (caso não esteja logado), permitir a seleção de **exatamente um time** ao qual ele pertence e confirmar a autorização dos escopos solicitados pelo cliente MCP.
- **Regras:**
  - Se não houver sessão Supabase ativa, redirecionar para `/sign-in` preservando os query params OAuth (`client_id`, `redirect_uri`, `state`, `code_challenge`, `code_challenge_method`, `scope`).
  - Exibir nome do cliente MCP (`McpOAuthClient.name`), lista de times ativos do usuário (`TeamMember`) e resumo claro dos escopos (`leads:read`, `leads:write`, `meetings:read`, `meetings:write`, `simulator:read`).
  - Validar `state`, `client_id` e `redirect_uri` antes de exibir o formulário de consentimento.
  - Respeitar permissões por nível (`master`, `manager`, `operator`) caso algum nível tenha escopo reduzido.
- **Interações:**
  - Selecionar um time na lista (radio/select).
  - Clicar em **Autorizar** -> gera código PKCE e redireciona para `redirect_uri?code=...&state=...`.
  - Clicar em **Cancelar** -> redireciona para `redirect_uri?error=access_denied&state=...`.
- **Estados:** `loading` (validando parâmetros/sessão), `empty` (usuário sem times ativos), `error` (parâmetros OAuth inválidos ou assinatura inativa), `ready` (formulário de seleção de time + escopos), `submitting`.
- **Estado de implementação:** Não iniciado.
- **Pendências:** Criar briefing `design/oauth-mcp-consent.md` pelo `screen-design-gate`.

---

## Tela 2 — Card Conexão MCP (`app/[supabaseId]/integrations/`)

- **Onde:** `app/[supabaseId]/integrations/features/components/McpIntegration.tsx` (ou sub-rota dedicada espelhando `StudioWebhookIntegration.tsx`) integrado em `IntegrationsContainer.tsx`.
- **Objetivo:** Exibir a URL do servidor MCP (`{NEXT_PUBLIC_APP_URL}/api/mcp`), orientações rápidas de conexão OAuth para Claude/Cursor/ChatGPT e listar/revogar conexões (`TeamMcpOAuthGrant`) ativas do time.
- **Regras:**
  - Controlado pelo feature slug `STUDIO_MCP` (`studio-mcp`) em `lib/features/feature-slugs.ts`.
  - Seguir o fluxo `page -> context -> service` (sem chamadas diretas à API em componentes visuais).
  - Não exibir tokens ou segredos em tela (apenas metadados do grant: nome do cliente, usuário que autorizou, escopos, `lastUsedAt` e ação de revogar).
- **Interações:**
  - Copiar URL do endpoint MCP (`POST /api/mcp`).
  - Visualizar lista de conexões ativas do time.
  - Clicar em **Revogar acesso** em um grant específico -> chama `DELETE /api/v1/integrations/mcp` e atualiza a lista.
- **Estados:** `loading` (skeleton), `empty` (nenhum cliente MCP conectado ao time), `error` (falha ao carregar grants), `populated` (lista de grants com botão de revogação).
- **Estado de implementação:** Não iniciado.
- **Pendências:** Criar briefing `design/integrations-mcp-card.md` pelo `screen-design-gate`.
