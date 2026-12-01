# SPEC Backend — MCP Corretor Studio (OAuth 2.1)

Documentação relacionada: [01-feature.md](./01-feature.md), [spec-frontend.md](./spec-frontend.md), [03-backend.md](./03-backend.md), [04-progresso.md](./04-progresso.md) e [05-decisoes.md](./05-decisoes.md).

## Cobertura funcional

| Capacidade | Estado | Referência alvo |
| --- | --- | --- |
| Metadata OAuth (`/.well-known/*`) | Não iniciado | `app/.well-known/oauth-protected-resource/route.ts`, `app/.well-known/oauth-authorization-server/route.ts` |
| Dynamic Client Registration (`DCR`) | Não iniciado | `app/api/oauth/mcp/register/route.ts` |
| Authorize PKCE + troca de token (`code` / `refresh_token`) | Não iniciado | `app/api/oauth/mcp/authorize/route.ts`, `app/api/oauth/mcp/token/route.ts` |
| Bypass de sessão no proxy | Não iniciado | `proxy.ts`, `lib/proxy/route-access.ts` |
| Auth MCP (`getMcpAccess` + JWT) | Não iniciado | `lib/mcp/auth/jwt.ts`, `lib/mcp/auth/getMcpAccess.ts` |
| Servidor MCP Streamable HTTP (`POST /api/mcp`) | Não iniciado | `app/api/mcp/route.ts`, `lib/mcp/server.ts`, `lib/mcp/rate-limit.ts` |
| Tools de CRM (criar lead, ver status, ver todos os leads) | Não iniciado | `lib/mcp/tools/crm.ts` -> `LeadUseCase` |
| Tools de Calendário (horários disponíveis, agendar, atualizar, cancelar) | Não iniciado | `lib/mcp/tools/calendar.ts` -> `LeadScheduleUseCase`, `LeadScheduleService`, `TeamScheduleSettingsUseCase` |
| Tools de Simulador de planos | Não iniciado | `lib/mcp/tools/simulator.ts` -> `PlanSimulatorUseCase` |
| Gestão de grants na UI (`GET/DELETE /api/v1/integrations/mcp`) | Não iniciado | `app/api/v1/integrations/mcp/route.ts` |

## Regras de negócio

- **R1 — Isolamento estrito por time (`team_id`):** O JWT emitido no consentimento OAuth fixa exatamente um `team_id` e um `profile_id`. Nenhuma tool pode listar, consultar ou alterar dados de outro time; tentativas com IDs de outro time devem retornar erro equivalente a `404` (não vazar existência).
- **R2 — Controle de acesso por nível (`UserRole`), não por função:**
  - `master` e `manager`: acesso completo às tools do time (`leads:read`, `leads:write`, `meetings:read`, `meetings:write`, `simulator:read`).
  - `operator`: acesso restrito ao seu escopo dentro do time (leitura/operação conforme regras de atribuição do `teamAccess.ts`; sem ações administrativas ou exclusão em massa).
  - Nenhuma regra de autorização do MCP deve depender de `UserFunction` (`SDR` / `CLOSER`).
- **R3 — Assinatura e billing:** Toda chamada MCP via `getMcpAccess` deve validar membership ativa, grant não revogado (`revokedAt === null`) e assinatura ativa (`isAccountSubscriptionActive` / `isTeamWriteBlockedByBilling`).
- **R4 — Arquitetura canônica:** Routes e handlers MCP não acessam Prisma diretamente; delegam exclusivamente a UseCases/Services (`LeadUseCase`, `LeadScheduleUseCase`, `LeadScheduleService`, `PlanSimulatorUseCase`).
- **R5 — Escopos OAuth da v1:** `leads:read`, `leads:write`, `meetings:read`, `meetings:write`, `simulator:read`.
- **R6 — Rate limiting e timeout:** `app/api/mcp/route.ts` exporta `maxDuration = 60` e aplica rate limit por IP, `client_id` e `profile_id` via `lib/mcp/rate-limit.ts`.

## Contratos

### Endpoints HTTP

| Método | Path | Estado atual | Estado alvo |
| --- | --- | --- | --- |
| `GET` | `/.well-known/oauth-protected-resource` | Inexistente | Metadata do resource server MCP (`resource`, `authorization_servers`, `scopes_supported`) |
| `GET` | `/.well-known/oauth-authorization-server` | Inexistente | Metadata OAuth 2.1 (`authorization_endpoint`, `token_endpoint`, `registration_endpoint`, `code_challenge_methods_supported: ["S256"]`) |
| `POST` | `/api/oauth/mcp/register` | Inexistente | Dynamic Client Registration (valida `redirect_uris`, gera `client_id`) |
| `GET` | `/api/oauth/mcp/authorize` | Inexistente | Valida `client_id`, `redirect_uri`, `code_challenge` (`S256`), `state` e redireciona para `/oauth/mcp/consent` |
| `POST` | `/api/oauth/mcp/token` | Inexistente | Troca `authorization_code` + `code_verifier` (ou `refresh_token`) por `access_token` JWT |
| `POST` | `/api/mcp` | Inexistente | Endpoint Streamable HTTP stateless autenticado por `Authorization: Bearer <jwt>` |
| `GET` | `/api/v1/integrations/mcp` | Inexistente | Lista grants OAuth ativos do time (autenticado via `getTeamAccess`) |
| `DELETE` | `/api/v1/integrations/mcp` | Inexistente | Revoga grant (`revokedAt = now()`) no time |

### Catálogo de tools MCP (v1)

| Tool | Tipo | Escopo | Origem no backend |
| --- | --- | --- | --- |
| `studio_list_my_teams` | Leitura (`readOnlyHint: true`) | Autenticado | Contexto do JWT + `Team` |
| `studio_create_lead` | Escrita | `leads:write` | `LeadUseCase` |
| `studio_get_lead` | Leitura (`readOnlyHint: true`) | `leads:read` | `LeadUseCase` (inclui status atual e dados do lead) |
| `studio_list_leads` | Leitura (`readOnlyHint: true`) | `leads:read` | `LeadUseCase` / `getCachedTeamLeads` (paginado) |
| `studio_list_available_slots` | Leitura (`readOnlyHint: true`) | `meetings:read` | `TeamScheduleSettingsUseCase` / `LeadScheduleService` / disponibilidade da agenda |
| `studio_list_meetings` | Leitura (`readOnlyHint: true`) | `meetings:read` | `LeadScheduleUseCase` / `LeadsSchedule` do time por período |
| `studio_schedule_meeting` | Escrita | `meetings:write` | `LeadScheduleUseCase` / `LeadScheduleService` |
| `studio_update_meeting` | Escrita | `meetings:write` | `LeadScheduleService` (reagendamento/atualização) |
| `studio_cancel_meeting` | Escrita | `meetings:write` | `LeadScheduleService` (cancelamento) |
| `studio_simulate_plans` | Leitura (`readOnlyHint: true`) | `simulator:read` | `PlanSimulatorUseCase.simulate` |
| `studio_search_plan_providers` | Leitura (`readOnlyHint: true`) | `simulator:read` | `PlanSimulatorUseCase.searchProviders` |
| `studio_get_plan_table_detail` | Leitura (`readOnlyHint: true`) | `simulator:read` | `PlanSimulatorUseCase.tableDetail` |

## Dados

### Novos models Prisma

- `McpOAuthClient` (`@@map("corretor_studio_mcp_oauth_clients")`): `id`, `clientId` (unique), `clientSecret?`, `name`, `redirectUris[]`, `createdAt`, `updatedAt`.
- `TeamMcpOAuthGrant` (`@@map("corretor_studio_team_mcp_oauth_grants")`): `id`, `teamId`, `profileId`, `clientId`, `scopes[]`, `refreshTokenHash?`, `revokedAt?`, `lastUsedAt?`, `createdAt`, `updatedAt` com `@@unique([teamId, profileId, clientId])`.
- `McpOAuthAuthorizationCode` (`@@map("corretor_studio_mcp_oauth_codes")`): `id`, `codeHash` (unique), `clientId`, `profileId`, `teamId`, `redirectUri`, `codeChallenge`, `scopes[]`, `expiresAt`, `consumedAt?`, `createdAt`.

### Variáveis de ambiente

Registrar em `lib/env/catalog.ts`, `.env.example` e `.env.test.example`:
- `MCP_OAUTH_JWT_SECRET` (segredo HMAC para assinatura/verificação dos tokens JWT MCP)
- `MCP_OAUTH_ISSUER` (issuer OAuth; padrão alinhado a `NEXT_PUBLIC_APP_URL`)

## Testes exigidos

| Teste | Escopo | Estado |
| --- | --- | --- |
| Unit: `jwt.ts` e `getMcpAccess.ts` | Assinatura/verificação, token expirado, grant revogado, bloqueio por billing, separação por `UserRole` (`master`/`manager`/`operator`) | Não iniciado |
| Unit: tools CRM, Calendário e Simulador | Isolamento cross-team (`404`), paginação e mapeamento de `Output` | Não iniciado |
| Integration: fluxo OAuth PKCE + DCR | `register -> authorize -> consent -> token -> POST /api/mcp` | Não iniciado |
| Contrato MCP | `tools/list` e `tools/call` via MCP Inspector / cliente headless | Não iniciado |

## Pendências

- Definir TTL exato do `access_token` (sugestão: `3600s` com `refresh_token` rotacionado) e confirmar se `operator` tem permissão `leads:write` / `meetings:write` apenas para leads atribuídos a ele ou para o time inteiro.
- Verificar em `PlanSimulatorUseCase.ts` quais parâmetros mínimos tornam `studio_simulate_plans` ergonômico para agentes de IA.
