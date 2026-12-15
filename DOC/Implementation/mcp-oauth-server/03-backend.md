# Notas de implementação — Backend MCPs

Referências: [spec-backend.md](./spec-backend.md), [01-feature.md](./01-feature.md), [04-progresso.md](./04-progresso.md) e [05-decisoes.md](./05-decisoes.md).

## B1 — Schema Prisma, env vars e bypass no proxy

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `prisma/schema.prisma` (`McpOAuthClient`, `TeamMcpOAuthGrant`, `BackofficeMcpOAuthGrant`, `McpOAuthAuthorizationCode`)
  - `prisma/migrations/<timestamp>_add_mcp_oauth_tables/migration.sql` e `prisma/erd/diagram.md`
  - `lib/env/catalog.ts`, `.env.example`, `.env.test.example` (`MCP_OAUTH_JWT_SECRET`, `MCP_OAUTH_ISSUER`)
  - `proxy.ts`, `lib/proxy/route-access.ts`
- **Gates:**
  - [ ] B1.G1: Migration gerada e aplicada no banco de teste local sem drift.
    - CHECK: `bun run db:migrate:from-prisma` e `bun run typecheck`
    - EXPECT: Exit code 0.
    - EVIDENCE: Não verificado.
  - [ ] B1.G2: Variáveis de ambiente validadas no catálogo.
    - CHECK: `bun test lib/env/env-catalog.test.ts`
    - EXPECT: Exit code 0.
    - EVIDENCE: Não verificado.

## B2 — Endpoints OAuth 2.1 (`Corretor Studio MCP` e `Backoffice Studio MCP`)

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `lib/mcp/auth/jwt.ts`, `lib/mcp/auth/getMcpAccess.ts`, `lib/mcp/backoffice/auth/getBackofficeMcpAccess.ts`
  - `app/.well-known/oauth-protected-resource/route.ts` e `app/.well-known/oauth-protected-resource/api/backoffice/mcp/route.ts`
  - `app/.well-known/oauth-authorization-server/route.ts` e `app/.well-known/oauth-authorization-server/api/oauth/backoffice-mcp/route.ts`
  - `app/api/oauth/mcp/{register,authorize,token}/route.ts`
  - `app/api/oauth/backoffice-mcp/{register,authorize,token}/route.ts`
- **Gates:**
  - [ ] B2.G1: Testes unitários de JWT, PKCE S256, `getMcpAccess` (`master`/`manager`/`operator`) e `getBackofficeMcpAccess` (`403` para não-backoffice).
    - CHECK: `bun test lib/mcp/`
    - EXPECT: Todos os cenários passam.
    - EVIDENCE: Não verificado.

## B3 — Servidor `Corretor Studio MCP` (`POST /api/mcp`)

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `app/api/mcp/route.ts` (`export const maxDuration = 60`, sem `// @ts-nocheck`)
  - `lib/mcp/server.ts`, `lib/mcp/rate-limit.ts`
  - `lib/mcp/tools/studio/{team,crm,calendar,simulator}.ts`
- **Gates:**
  - [ ] B3.G1: Tools delegam aos UseCases/Services (`LeadUseCase`, `LeadScheduleUseCase`, `LeadScheduleService`, `TeamScheduleSettingsUseCase`, `PlanSimulatorUseCase`) e passam no MCP Inspector.
    - CHECK: `bun test lib/mcp/`
    - EXPECT: Isolamento por `team_id` e controle por `UserRole` validados.
    - EVIDENCE: Não verificado.

## B4 — Servidor `Backoffice Studio MCP` (`POST /api/backoffice/mcp`)

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `app/api/backoffice/mcp/route.ts` (`export const maxDuration = 60`, sem `// @ts-nocheck`)
  - `lib/mcp/backoffice/server.ts`
  - `lib/mcp/tools/backoffice/{clients,billing,products,crm,forms,communications,operations}.ts`
- **Gates:**
  - [ ] B4.G1: Catálogo completo de tools `backoffice_*` registrado por domínio e protegido por `isBackofficeRole`.
    - CHECK: `bun test lib/mcp/backoffice/`
    - EXPECT: Qualquer token não-backoffice falha fechado com `403`.
    - EVIDENCE: Não verificado.

## B5 — Feature slug `studio-mcp` e APIs de gestão de grants

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `lib/features/feature-slugs.ts` (`STUDIO_MCP: "studio-mcp"`, filha de `integration`)
  - `prisma/migrations/<timestamp>_seed_studio_mcp/migration.sql`
  - `prisma/seed-backoffice-products.ts`
  - `app/api/v1/integrations/mcp/route.ts`
  - `app/api/v1/backoffice/integrations/mcp/route.ts`
- **Gates:**
  - [ ] B5.G1: `GET/DELETE` listam e revogam grants corretamente em ambos os contextos.
    - CHECK: `bun test app/api/v1/integrations/mcp/ app/api/v1/backoffice/integrations/mcp/`
    - EXPECT: Revogação invalida chamadas subsequentes.
    - EVIDENCE: Não verificado.
