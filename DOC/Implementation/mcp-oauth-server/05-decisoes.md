# Decisões — MCP Corretor Studio (OAuth 2.1)

Documentação relacionada: [01-feature.md](./01-feature.md), [spec-backend.md](./spec-backend.md), [spec-frontend.md](./spec-frontend.md) e [04-progresso.md](./04-progresso.md).

## D1 — Autenticação 100% OAuth 2.1 (PKCE + DCR)

- **Decisão:** Adotar exclusivamente OAuth 2.1 com PKCE (`S256`) e Dynamic Client Registration (DCR), emitindo JWT assinado com `team_id` e `profile_id` fixados no consentimento. Descartar o modelo de token estático (`TeamMcpToken`) da PR #219.
- **Por quê:** OAuth 2.1 é requisito para publicação em diretórios de conectores (Claude, ChatGPT), garante revogação granular por grant (`TeamMcpOAuthGrant`), elimina segredos estáticos de longa duração e alinha com o contrato de runtime do Hermes.
- **Consequências:** Requer endpoints `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`, `/api/oauth/mcp/{register,authorize,token}`, página `/oauth/mcp/consent`, bypass em `proxy.ts` e variáveis `MCP_OAUTH_JWT_SECRET` e `MCP_OAUTH_ISSUER`.
- **Status:** Decidido em 2026-12-01 pelo usuário.

## D2 — Recorte inicial de tools (CRM, Calendário e Simulador de planos)

- **Decisão:** Limitar a v1 às tools de CRM (criar lead, ver status, ver todos os leads), Calendário (horários disponíveis, agendamento de lead, atualização e cancelamento de agenda) e Simulador de planos, além de `studio_list_my_teams`.
- **Por quê:** Entrega valor imediato nos fluxos principais do corretor sem inflar a superfície de escrita/risco (deixando tarefas e anexos para iteração posterior).
- **Consequências:** `tools` de `tasks` e `attachments` ficam fora da v1; o catálogo de escopos OAuth fica enxuto (`leads:read`, `leads:write`, `meetings:read`, `meetings:write`, `simulator:read`).
- **Status:** Decidido em 2026-12-01 pelo usuário.

## D3 — Controle de acesso por nível (`UserRole`), não por função (`UserFunction`)

- **Decisão:** Separar permissões das tools e da feature `studio-mcp` pelo nível de acesso (`master`, `manager`, `operator` em `TeamMember.role` / `lib/roles.ts`), e não pela função (`SDR` / `CLOSER`).
- **Por quê:** Alinha o comportamento do MCP ao modelo de governança de papéis do time, evitando acoplar regras de autorização a funções operacionais.
- **Consequências:** `getMcpAccess` e as tools devem checar `access.teamMember.role` (`master`, `manager`, `operator`), diferenciando operações amplas de gestão (`master`/`manager`) das operações escopadas do `operator`.
- **Status:** Decidido em 2026-12-01 pelo usuário.

## D4 — Branch dedicada a partir de `origin/develop`

- **Decisão:** Trabalhar na branch `feat/mcp-oauth-server` criada a partir de `origin/develop` (`7c1a74c33`), preservando as alterações locais da branch `feature/vercel-ci-e2e` em `git stash`.
- **Por quê:** Evita misturar mudanças não relacionadas (calendário, bethania, catálogo de env) com a nova feature MCP.
- **Consequências:** A implementação e os commits do MCP seguem limpos sobre `origin/develop`.
- **Status:** Decidido em 2026-12-01 pelo usuário (branch criada e verificada).

## D5 — Reuso de UseCases e Services existentes (sem `CrmMcpRepository`)

- **Decisão:** As tools MCP devem invocar diretamente os UseCases e Services existentes (`LeadUseCase`, `LeadScheduleUseCase`, `LeadScheduleService`, `PlanSimulatorUseCase`), proibindo acesso direto ao Prisma fora dos repositórios já existentes.
- **Por quê:** Regra obrigatória do `agents.md` (`Route -> UseCase -> [Service] -> Repository/Prisma`), garantindo consistência de regras de negócio, webhooks, auditoria e validações.
- **Consequências:** Não portar `CrmMcpRepository.ts` da PR #219; usar `@modelcontextprotocol/sdk` diretamente sem `// @ts-nocheck`.
- **Status:** Decidido em 2026-12-01 (alinhado ao `agents.md` e à spec do Obsidian).
