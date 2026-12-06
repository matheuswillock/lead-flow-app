# Progresso — MCP Corretor Studio (OAuth 2.1)

Documentação relacionada: [README.md](./README.md), [01-feature.md](./01-feature.md), [spec-backend.md](./spec-backend.md), [spec-frontend.md](./spec-frontend.md) e [05-decisoes.md](./05-decisoes.md).

## Estado da entrega

- **Branch atual:** `feat/mcp-oauth-server` (criada a partir de `origin/develop` em `7c1a74c33`).
- **Commit base:** `7c1a74c33` (`origin/develop`).
- **Estado do push:** Não iniciado (apenas documentação local criada nesta etapa).
- **Estado geral:** Fase 0 (documentação e planejamento) em andamento; implementação de código ainda não iniciada conforme solicitação do usuário.

## Árvore de execução

- [x] Fase 0 — Levantamento PR #219 (`origin/claude/mcp-corretor-studio-bclgu`) vs. specs do Obsidian e criação da branch `feat/mcp-oauth-server`
- [x] Fase 0 — Documentação dos dois MCPs (`Corretor Studio MCP` e `Backoffice Studio MCP`) em `DOC/Implementation/mcp-oauth-server/` e `docs/MCP_CORRETOR_STUDIO.md`
- [ ] Fase 1 — Schema Prisma, env vars, proxy bypass e OAuth 2.1 + consentimentos
- [ ] Fase 2 — `Corretor Studio MCP` (`POST /api/mcp`) + tools `studio_*` (CRM, Calendário, Simulador)
- [ ] Fase 3 — `Backoffice Studio MCP` (`POST /api/backoffice/mcp`) + catálogo completo `backoffice_*`
- [ ] Fase 4 — Feature `studio-mcp` (filha de `integration`) + telas dedicadas em Integrações e Backoffice
- [ ] Fase 5 — Testes, hardening, MCP Inspector e validações de governança

## Auditoria

| Verificação | Comando | Resultado |
| --- | --- | --- |
| Branch limpa criada a partir de `origin/develop` | `git status -sb` | `## feat/mcp-oauth-server...origin/develop` (2026-12-01) |
| Ausência de arquivos MCP prévios na branch | `find app lib prisma -iname "*mcp*"` | Nenhum arquivo encontrado em `origin/develop` (2026-12-01) |
| Lint de português estrito (`lint:pt-br:strict`) | Pendente execução após criação dos docs | Pendente |

## Registro cronológico (append-only)

- **2026-12-01:** Comparado o código da PR #219 (`origin/claude/mcp-corretor-studio-bclgu`) com a spec do Obsidian (`Corretor studio/Specs/Produto/Corretor Studio MCP/index.md` e `specs/corretor-studio-mcp/*`). Definido com o usuário: 100% OAuth 2.1, acesso por nível (`master`/`manager`/`operator`, não por função), recorte inicial de tools em CRM (criar lead, ver status, ver todos os leads), Calendário (horários disponíveis, agendar, atualizar, cancelar) e Simulador de planos. Criada branch `feat/mcp-oauth-server` a partir de `origin/develop` (`7c1a74c33`), preservando WIP de `feature/vercel-ci-e2e` em `git stash`.
- **2026-12-01 (implementação Corretor Studio MCP):** Implementado o `Corretor Studio MCP` em `feat/mcp-oauth-server`: schema Prisma + migrations (`20261201200516_seed-studio-mcp.sql` e `20261201201542_add-mcp-oauth-tables.sql`), `McpOAuthRepository`, `McpOAuthUseCase`, endpoints OAuth 2.1 (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`, `/api/oauth/mcp/{register,authorize,token,consent}`), `/oauth/mcp/consent`, `POST /api/mcp` com tools `studio_*` (CRM, Calendário e Simulador de planos), feature `studio-mcp` filha de `integration`, UI em `app/[supabaseId]/integrations/mcp` com guias para Gemini (Antigravity), Claude, ChatGPT e Cursor, página pública `/llm`, `/llms.txt` e metadados/JSON-LD em `app/layout.tsx`, `app/robots.ts` e `app/sitemap.ts`. Validados com exit 0: `tsc --noEmit`, `bun run lint`, `governance:check*`, `lint:pt-br:strict`, `design:check`, `bun test proxy.test.ts lib/env/validation.test.ts lib/mcp/` (45 pass) e `bun run test:ui` (145 pass). Pendente: execução em container (`podman compose`) para migrations locais, E2E Playwright e verificação visual renderizada (`browser-harness`).

## Pendências que bloqueiam

- Aprovação do usuário para iniciar a Fase 1 (código).
- Definição de TTL do access token (1h vs 24h) e escopo exato de escrita do `operator` em leads/agendamentos de terceiros dentro do time.

## Gates raiz

- [ ] R1: `bun run typecheck` passa com exit code 0 após implementação.
  - CHECK: `bun run typecheck`
  - EXPECT: Exit code 0.
  - EVIDENCE: Não verificado.
- [ ] R2: `bun run lint` e `bun run lint:pt-br:strict` passam com exit code 0.
  - CHECK: `bun run lint && bun run lint:pt-br:strict`
  - EXPECT: Exit code 0.
  - EVIDENCE: Não verificado.
- [ ] R3: Checks de governança passam com exit code 0.
  - CHECK: `bun run governance:check && bun run governance:check-e2e-pages && bun run governance:check-responsive && bun run governance:check-api-masking`
  - EXPECT: Exit code 0.
  - EVIDENCE: Não verificado.
- [ ] R4: Testes unitários, de integração e E2E relevantes passam no container stack (`podman compose`).
  - CHECK: `bun run test:compose:unit && bun run test:compose:integration`
  - EXPECT: Exit code 0.
  - EVIDENCE: Não verificado.
