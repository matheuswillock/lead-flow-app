# SPEC Frontend — `Corretor Studio MCP` e `Backoffice Studio MCP`

Documentação relacionada: [01-feature.md](./01-feature.md), [spec-backend.md](./spec-backend.md), [02-frontend.md](./02-frontend.md), [04-progresso.md](./04-progresso.md) e [05-decisoes.md](./05-decisoes.md).

## Índice de telas

| Tela / componente | MCP | Rota / localização | Estado |
| --- | --- | --- | --- |
| Consentimento OAuth (`Corretor Studio MCP`) | `Corretor Studio MCP` | `app/oauth/mcp/consent/page.tsx` | Não iniciado |
| Card/Tela Conexão MCP em Integrações | `Corretor Studio MCP` | `app/[supabaseId]/integrations/` (`McpIntegration.tsx` + `IntegrationsContainer.tsx`) | Não iniciado |
| Consentimento OAuth (`Backoffice Studio MCP`) | `Backoffice Studio MCP` | `app/backoffice/oauth/mcp/consent/page.tsx` | Não iniciado |
| Página Conexão MCP no Backoffice | `Backoffice Studio MCP` | `app/backoffice/(app)/integracoes/mcp/page.tsx` (linkada a partir de `app/backoffice/(app)/integracoes/`) | Não iniciado |

> Regra (`screen-design-gate`): antes de escrever JSX para qualquer uma das telas, criar e aprovar o briefing de design em `DOC/Implementation/mcp-oauth-server/design/<tela>.md`.

---

## Tela 1 — Consentimento OAuth `Corretor Studio MCP` (`/oauth/mcp/consent`)

- **Onde:** `app/oauth/mcp/consent/page.tsx`.
- **Objetivo:** Autenticar o usuário via Supabase, permitir a seleção de **exatamente um time** ao qual ele pertence e confirmar a autorização dos escopos solicitados pelo cliente MCP.
- **Regras:**
  - Redirecionar para `/sign-in` preservando os query params OAuth se não houver sessão Supabase ativa.
  - Exibir nome do cliente (`McpOAuthClient.name`), lista de times ativos (`TeamMember`) e resumo dos escopos (`leads:read`, `leads:write`, `meetings:read`, `meetings:write`, `simulator:read`).
  - Validar `state`, `client_id` (`targetAudience === "studio"`) e `redirect_uri`.
- **Interações:** Selecionar um time -> **Autorizar** (redirect com `code` + `state`) ou **Cancelar** (`error=access_denied`).
- **Estados:** `loading`, `empty` (sem times ativos), `error` (parâmetros inválidos ou assinatura inativa), `ready`, `submitting`.
- **Estado de implementação:** Não iniciado.

---

## Tela 2 — `Corretor Studio MCP` em Integrações (`app/[supabaseId]/integrations/`)

- **Onde:** `app/[supabaseId]/integrations/features/components/McpIntegration.tsx` integrado a `IntegrationsContainer.tsx` (e/ou rota filha `app/[supabaseId]/integrations/mcp/page.tsx`).
- **Objetivo:** Exibir URL do servidor (`{NEXT_PUBLIC_APP_URL}/api/mcp`), instruções de conexão OAuth para Claude/Cursor/ChatGPT e listar/revogar grants ativos do time.
- **Regras:**
  - Controlado pelo feature slug próprio **`STUDIO_MCP: "studio-mcp"`**, cadastrado como **filha de Integrações (`parentSlug: "integration"`)** e visível apenas para quem possui acesso à feature.
  - Nunca exibir informações ou referências do `Backoffice Studio MCP` nesta tela.
  - Seguir o fluxo `page -> context -> service`.
- **Interações:** Copiar URL do servidor, visualizar grants do time e clicar em **Revogar acesso** (`DELETE /api/v1/integrations/mcp`).
- **Estados:** `loading`, `empty`, `error`, `populated`.
- **Estado de implementação:** Não iniciado.

---

## Tela 3 — Consentimento OAuth `Backoffice Studio MCP` (`/backoffice/oauth/mcp/consent`)

- **Onde:** `app/backoffice/oauth/mcp/consent/page.tsx`.
- **Objetivo:** Autenticar usuário do Backoffice (`isBackofficeRole`) e confirmar autorização para o cliente MCP acessar as tools `backoffice_*`.
- **Regras:**
  - Bloquear com tela de acesso negado (`403`) qualquer usuário que não possua papel `backoffice`, sem permitir seleção de time de produto.
  - Validar `client_id` (`targetAudience === "backoffice"`), `redirect_uri`, `code_challenge` (`S256`) e `state`.
- **Interações:** **Autorizar** (redirect com `code` + `state`) ou **Cancelar**.
- **Estados:** `loading`, `forbidden` (não é usuário backoffice), `error`, `ready`, `submitting`.
- **Estado de implementação:** Não iniciado.

---

## Tela 4 — Página `Backoffice Studio MCP` (`app/backoffice/(app)/integracoes/mcp/page.tsx`)

- **Onde:** `app/backoffice/(app)/integracoes/mcp/page.tsx` (com card de entrada em `app/backoffice/(app)/integracoes/`).
- **Objetivo:** Tela exclusiva para usuários do Backoffice exibindo a URL do servidor (`{NEXT_PUBLIC_APP_URL}/api/backoffice/mcp`), guia de conexão OAuth, catálogo resumido das tools `backoffice_*` e listagem/revogação dos grants ativos (`BackofficeMcpOAuthGrant`).
- **Regras:**
  - Protegida pelo layout/guard do Backoffice (`app/backoffice/(app)/layout.tsx` + `isBackofficeRole`).
  - Invisível para usuários do produto Corretor Studio (`master`, `manager`, `operator`).
  - Seguir `page -> context -> service` com `GET/DELETE /api/v1/backoffice/integrations/mcp`.
- **Interações:** Copiar endpoint `/api/backoffice/mcp`, filtrar/visualizar grants ativos e clicar em **Revogar acesso**.
- **Estados:** `loading`, `empty`, `error`, `populated`.
- **Estado de implementação:** Não iniciado.
