# Decisões — MCP Corretor Studio e Backoffice Studio MCP

Documentação relacionada: [01-feature.md](./01-feature.md), [spec-backend.md](./spec-backend.md), [spec-frontend.md](./spec-frontend.md) e [04-progresso.md](./04-progresso.md).

## D1 — Autenticação 100% OAuth 2.1 (PKCE + DCR)

- **Decisão:** Adotar exclusivamente OAuth 2.1 com PKCE (`S256`) e Dynamic Client Registration (DCR), descartando tokens estáticos (`TeamMcpToken`).
- **Por quê:** Garante revogação granular por grant, compatibilidade com diretórios de conectores (Claude, ChatGPT) e segurança sem segredos estáticos em URL.
- **Consequências:** Exige endpoints `/.well-known/*`, `/api/oauth/*`, páginas de consentimento, bypass em `proxy.ts` e variáveis `MCP_OAUTH_JWT_SECRET` e `MCP_OAUTH_ISSUER`.
- **Status:** Decidido em 2026-12-01 pelo usuário.

## D2 — Recorte inicial do `Corretor Studio MCP` (CRM, Calendário e Simulador)

- **Decisão:** Limitar a v1 do `Corretor Studio MCP` às tools de CRM (criar lead, ver status, ver todos os leads), Calendário (horários disponíveis, agendar, atualizar e cancelar) e Simulador de planos, além de `studio_list_my_teams`.
- **Por quê:** Entrega os fluxos principais do corretor/gestor com superfície controlada.
- **Consequências:** Tools de tarefas e anexos ficam fora da v1 do `Corretor Studio MCP`.
- **Status:** Decidido em 2026-12-01 pelo usuário.

## D3 — Controle de acesso por nível (`UserRole`), não por função (`UserFunction`)

- **Decisão:** No `Corretor Studio MCP`, separar permissões por `master`, `manager` e `operator` (`TeamMember.role`), sem usar `SDR`/`CLOSER`.
- **Por quê:** Mantém o modelo de autorização alinhado à hierarquia de papéis do time.
- **Consequências:** `getMcpAccess` valida `role` e membership ativa antes de executar qualquer tool.
- **Status:** Decidido em 2026-12-01 pelo usuário.

## D4 — Branch dedicada a partir de `origin/develop`

- **Decisão:** Trabalhar na branch `feat/mcp-oauth-server` criada a partir de `origin/develop` (`7c1a74c33`), preservando o WIP de `feature/vercel-ci-e2e` em `git stash`.
- **Por quê:** Isola a iniciativa MCP de alterações paralelas não relacionadas.
- **Consequências:** Histórico limpo sobre `origin/develop`.
- **Status:** Decidido em 2026-12-01 pelo usuário.

## D5 — Reuso de UseCases e Services existentes (sem `CrmMcpRepository`)

- **Decisão:** Todas as tools de ambos os MCPs invocam os UseCases e Services existentes (`Route -> UseCase -> [Service] -> Repository`), sem consultas Prisma diretas nos handlers MCP.
- **Por quê:** Conformidade obrigatória com `agents.md`.
- **Consequências:** Reutiliza validações, webhooks, auditoria e regras de negócio existentes.
- **Status:** Decidido em 2026-12-01.

## D6 — Dois MCPs separados com nomes, telas e visibilidade distintos

- **Decisão:** Criar dois servidores MCP independentes:
  1. **`Corretor Studio MCP`** (`studio_*`, `/api/mcp`), com slug próprio `studio-mcp` filho de `integration` (`CONFIGURATION`) em `lib/features/feature-slugs.ts` e tela em `app/[supabaseId]/integrations/`.
  2. **`Backoffice Studio MCP`** (`backoffice_*`, `/api/backoffice/mcp`), exclusivo para usuários `backoffice` (`isBackofficeRole`), invisível para usuários do Corretor Studio, com tela dedicada em `app/backoffice/(app)/integracoes/mcp/` e catálogo completo das operações de Backoffice.
- **Por quê:** Evita misturar superfície de produto multi-tenant (escopada por `team_id`) com operações administrativas globais do Backoffice, garantindo nomes distintos, isolamento de segurança e UI dedicada em cada contexto.
- **Consequências:** Requer endpoints OAuth, grants e páginas de consentimento/gestão separados para produto e backoffice, além da migration de seed para `studio-mcp` sob `integration`.
- **Status:** Decidido em 2026-12-01 pelo usuário.
