# MCP Corretor Studio (OAuth 2.1)

## Por que a feature existe

Corretores e gestores utilizam assistentes de IA (Claude, ChatGPT, Cursor e runtimes como Hermes) no fluxo diário, mas o Corretor Studio hoje só expõe dados via app web autenticado por sessão Supabase ou integrações pontuais inbound (como Studio Webhook). Não há um servidor MCP (Model Context Protocol) padronizado para que agentes consultem e operem o CRM, a agenda e o simulador de planos com segurança e isolamento estrito por time.

A PR #219 (`origin/claude/mcp-corretor-studio-bclgu`) propôs uma primeira versão baseada em token estático (`TeamMcpToken`) e repositório próprio (`CrmMcpRepository`). Esta especificação evolui essa iniciativa para **100% OAuth 2.1 (PKCE + Dynamic Client Registration)**, reutilizando diretamente os UseCases e Services da aplicação conforme a governança do `agents.md`.

## O que a feature implementa

| Fase | Escopo | Estado |
| --- | --- | --- |
| Fase 0 — Documentação e arquitetura | Especificação funcional, técnica, decisões, gates e guia de uso/implementação | Localmente |
| Fase 1 — Schema, env, proxy e OAuth 2.1 | Models `McpOAuthClient`, `TeamMcpOAuthGrant`, códigos PKCE, `lib/mcp/auth/*`, rotas `/.well-known/oauth-*`, `/api/oauth/mcp/*`, `/oauth/mcp/consent` e bypass em `proxy.ts` | Não iniciado |
| Fase 2 — Servidor MCP e tools de leitura | Endpoint `POST /api/mcp` (Streamable HTTP stateless), rate limiting e tools read-only (time, leads, horários disponíveis, agendamentos e simulador de planos) | Não iniciado |
| Fase 3 — Tools de escrita | Criação de lead e agendamento/atualização/cancelamento de reunião via `LeadUseCase`, `LeadScheduleUseCase` e `LeadScheduleService` | Não iniciado |
| Fase 4 — Feature gate e UI em Integrações | Feature `studio-mcp` (`PUBLIC`), API `/api/v1/integrations/mcp` e card de gerenciamento/revogação em `app/[supabaseId]/integrations/` | Não iniciado |
| Fase 5 — Testes, hardening e validação | Testes unitários/integração, MCP Inspector, `typecheck`, `lint`, `governance:check` e `design:check` | Não iniciado |

### Tools previstas na v1

- **Contexto do time:** `studio_list_my_teams`
- **CRM (Leads):** `studio_create_lead`, `studio_get_lead_status` (ou `studio_get_lead`), `studio_list_leads`
- **Calendário (Disponibilidade e Agendamentos):** `studio_list_available_slots`, `studio_list_meetings`, `studio_schedule_meeting`, `studio_update_meeting`, `studio_cancel_meeting`
- **Simulador de planos:** `studio_simulate_plans`, `studio_search_plan_providers`, `studio_get_plan_table_detail`

## Decisões

Ver detalhamento completo em [05-decisoes.md](./05-decisoes.md):

- **D1:** Autenticação 100% OAuth 2.1 (PKCE S256 + DCR), sem token estático (`TeamMcpToken`) na v1.
- **D2:** Escopo inicial focado em CRM (criar lead, ver status, ver todos os leads), Calendário (horários disponíveis, agendar, atualizar e cancelar) e Simulador de planos.
- **D3:** Controle de acesso separado por nível (`master`, `manager`, `operator` via `UserRole`), e não por função (`SDR`/`CLOSER`).
- **D4:** Trabalho isolado na branch `feat/mcp-oauth-server` criada a partir de `origin/develop`.
- **D5:** Reuso obrigatório dos UseCases e Services existentes (`Route -> UseCase -> [Service] -> Repository`), sem camada Prisma paralela.

## Fora de escopo

- Tokens estáticos (`TeamMcpToken` / PAT) para MCP (mantidos apenas no Studio Webhook).
- Tools de tarefas (`tasks`), anexos (`attachments`), transferência de leads, WhatsApp, e-mail marketing, billing e backoffice nesta fase inicial.
- Widgets MCP (`build-mcp-app` / iframes) — respostas em JSON estruturado e texto.
- Subprojeto Vercel separado (executa no mesmo monólito Next.js).

## Riscos

- **Limites de tipo no TypeScript (`TS2589`):** a PR #219 precisou de `// @ts-nocheck` por profundidade de tipos do `zod/v3` com `mcp-handler`. Na v1, deve-se usar `@modelcontextprotocol/sdk` diretamente com schemas tipados sem `// @ts-nocheck`.
- **Vazamento cross-team:** qualquer tool que aceite `leadId` ou `teamId` deve validar `resource.teamId === jwt.team_id` e falhar com `404` quando pertencer a outro time.
- **Cold start e timeout na Vercel:** consultas de listagem de leads e simulação devem exigir paginação e `export const maxDuration = 60`.
- **Abuso em DCR (`/api/oauth/mcp/register`):** exige validação estrita de `redirect_uris` e rate limit por IP.

## Fontes

- PR #219: `origin/claude/mcp-corretor-studio-bclgu` (commit `3ad90489d`)
- Vault Obsidian: `Corretor studio/Specs/Produto/Corretor Studio MCP/index.md` e `specs/corretor-studio-mcp/*`
- Código existente no repositório (`origin/develop` / `HEAD`):
  - `app/api/v1/utils/teamAccess.ts`
  - `app/api/useCases/leads/LeadUseCase.ts`
  - `app/api/useCases/leads/LeadScheduleUseCase.ts`
  - `app/api/services/leadSchedule/LeadScheduleService.ts`
  - `app/api/useCases/planSimulator/PlanSimulatorUseCase.ts`
  - `app/api/v1/integrations/availability/route.ts`
  - `app/api/v1/integrations/pre-schedule-slots/route.ts`
  - `lib/env/catalog.ts`
  - `proxy.ts`
