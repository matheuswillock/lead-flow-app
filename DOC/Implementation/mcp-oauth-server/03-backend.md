# Notas de implementação — Backend MCP Corretor Studio

Referências: [spec-backend.md](./spec-backend.md), [01-feature.md](./01-feature.md), [04-progresso.md](./04-progresso.md) e [05-decisoes.md](./05-decisoes.md).

## B1 — Schema Prisma, env vars e bypass no proxy

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `prisma/schema.prisma` (`McpOAuthClient`, `TeamMcpOAuthGrant`, `McpOAuthAuthorizationCode`)
  - `prisma/migrations/<timestamp>_add_mcp_oauth_tables/migration.sql`
  - `prisma/erd/diagram.md`
  - `lib/env/catalog.ts`, `.env.example`, `.env.test.example` (`MCP_OAUTH_JWT_SECRET`, `MCP_OAUTH_ISSUER`)
  - `proxy.ts`, `lib/proxy/route-access.ts`
- **Gates:**
  - [ ] B1.G1: Migration gerada e aplicada no banco de teste local sem drift.
    - CHECK: `bun run db:migrate:from-prisma` e `bun run typecheck`
    - EXPECT: Migration gerada de forma idempotente e typecheck com exit 0.
    - EVIDENCE: Não verificado.
  - [ ] B1.G2: Variáveis de ambiente validadas no catálogo e documentadas.
    - CHECK: `bun test lib/env/env-catalog.test.ts`
    - EXPECT: Testes do catálogo de env passam com exit 0.
    - EVIDENCE: Não verificado.

## B2 — Endpoints OAuth 2.1 (`/.well-known/*` e `/api/oauth/mcp/*`)

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `lib/mcp/auth/jwt.ts`, `lib/mcp/auth/getMcpAccess.ts`
  - `app/.well-known/oauth-protected-resource/route.ts`
  - `app/.well-known/oauth-authorization-server/route.ts`
  - `app/api/oauth/mcp/register/route.ts`
  - `app/api/oauth/mcp/authorize/route.ts`
  - `app/api/oauth/mcp/token/route.ts`
- **Gates:**
  - [ ] B2.G1: Testes unitários de JWT, PKCE S256 e `getMcpAccess` (incluindo checagem por `UserRole`: `master`, `manager`, `operator`).
    - CHECK: `bun test lib/mcp/`
    - EXPECT: Todos os casos passam, incluindo rejeição de grant revogado e cross-team.
    - EVIDENCE: Não verificado.

## B3 — Servidor MCP (`POST /api/mcp`) e tools (CRM, Calendário e Simulador)

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `app/api/mcp/route.ts` (`export const maxDuration = 60`, sem `// @ts-nocheck`)
  - `lib/mcp/server.ts`, `lib/mcp/rate-limit.ts`
  - `lib/mcp/tools/team.ts` (`studio_list_my_teams`)
  - `lib/mcp/tools/crm.ts` (`studio_create_lead`, `studio_get_lead`, `studio_list_leads`)
  - `lib/mcp/tools/calendar.ts` (`studio_list_available_slots`, `studio_list_meetings`, `studio_schedule_meeting`, `studio_update_meeting`, `studio_cancel_meeting`)
  - `lib/mcp/tools/simulator.ts` (`studio_simulate_plans`, `studio_search_plan_providers`, `studio_get_plan_table_detail`)
- **Gates:**
  - [ ] B3.G1: Todas as tools delegam aos UseCases/Services existentes sem acessar Prisma diretamente e passam no MCP Inspector.
    - CHECK: `bun test lib/mcp/` e `npx @modelcontextprotocol/inspector`
    - EXPECT: `tools/list` e `tools/call` respondem com `team_id` isolado e sem erros de tipo.
    - EVIDENCE: Não verificado.

## B4 — Feature gate `studio-mcp` e API de grants

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `lib/features/feature-slugs.ts`
  - `prisma/migrations/<timestamp>_seed_studio_mcp/migration.sql`
  - `prisma/seed-backoffice-products.ts`
  - `app/api/v1/integrations/mcp/route.ts`
- **Gates:**
  - [ ] B4.G1: `GET/DELETE /api/v1/integrations/mcp` listam e revogam grants do time autenticado.
    - CHECK: `bun test app/api/v1/integrations/mcp/`
    - EXPECT: Revogação invalida tokens seguintes em `getMcpAccess`.
    - EVIDENCE: Não verificado.
