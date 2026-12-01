# MCP Corretor Studio — O que é, como funciona, como usar e como implementar

Este guia consolida a visão de produto e engenharia do servidor **MCP (Model Context Protocol)** do Corretor Studio, alinhado à arquitetura do repositório (`agents.md`) e às especificações em [DOC/Implementation/mcp-oauth-server/](../DOC/Implementation/mcp-oauth-server/README.md).

---

## 1. O que é o MCP do Corretor Studio

O **MCP (Model Context Protocol)** é um protocolo aberto que permite que assistentes e agentes de IA (como Claude, ChatGPT, Cursor e o runtime Hermes) descubram e executem ferramentas (`tools`) estruturadas em sistemas externos.

No **Corretor Studio**, o servidor MCP expõe operações seguras do CRM, do Calendário e do Simulador de Planos diretamente via HTTP (`POST /api/mcp`), permitindo que o corretor ou gestor opere o time por linguagem natural sem abrir mão de:

- **Isolamento estrito por time (`team_id`):** cada conexão autoriza exatamente um time.
- **Autenticação OAuth 2.1 (PKCE + DCR):** padrão exigido pelos diretórios oficiais de conectores, sem segredos estáticos em URL.
- **Controle por nível de acesso (`master`, `manager`, `operator`):** respeitando a hierarquia de papéis do time e as regras de assinatura/billing.

### Diferença entre Studio Webhook e MCP

| Integração | Autenticação | Direção | Escopo |
| --- | --- | --- | --- |
| **Studio Webhook** | PAT estático na URL | Inbound (externo -> Studio) | Apenas entrada/criação de leads |
| **MCP Corretor Studio** | OAuth 2.1 (JWT por time) | Bidirecional (agente <-> Studio) | Consulta e operação de CRM, Calendário e Simulador |

---

## 2. Como funciona

### Arquitetura e fluxo de autenticação (OAuth 2.1)

O servidor MCP roda no mesmo deploy Next.js/Vercel do Corretor Studio, de forma stateless (`StreamableHTTPServerTransport`), e delega todas as regras de negócio aos UseCases e Services já existentes.

```mermaid
sequenceDiagram
  participant Client as Cliente MCP (Claude / Cursor)
  participant OAuth as /api/oauth/mcp/*
  participant Consent as /oauth/mcp/consent
  participant Supabase as Sessão Supabase
  participant MCP as POST /api/mcp
  participant UC as UseCases / Services

  Client->>OAuth: 1. POST /register (DCR)
  Client->>OAuth: 2. GET /authorize (PKCE S256)
  OAuth->>Consent: 3. Redireciona para consentimento
  Consent->>Supabase: 4. Valida sessão do usuário
  Note over Consent: Usuário escolhe UM time e confirma escopos
  Consent->>OAuth: 5. Gera authorization_code
  Client->>OAuth: 6. POST /token (code + code_verifier)
  OAuth-->>Client: 7. access_token (JWT com team_id + profile_id)
  Client->>MCP: 8. tools/call (Authorization: Bearer JWT)
  MCP->>MCP: 9. getMcpAccess() valida grant, role e billing
  MCP->>UC: 10. Executa UseCase escopado ao team_id
  UC-->>MCP: 11. Output estruturado
  MCP-->>Client: 12. JSON + texto acionável
```

### Camadas internas

```text
POST /api/mcp -> getMcpAccess(Bearer JWT) -> Tool Handler (Zod) -> UseCase / Service -> Repository -> Prisma
```

1. **`getMcpAccess` (`lib/mcp/auth/getMcpAccess.ts`):**
   - Valida a assinatura do JWT (`MCP_OAUTH_JWT_SECRET`).
   - Verifica se o grant (`TeamMcpOAuthGrant`) não foi revogado (`revokedAt === null`).
   - Carrega a membership ativa (`TeamMember`) para `(team_id, profile_id)`.
   - Valida assinatura ativa da conta (`isAccountSubscriptionActive`) e bloqueios de billing (`isTeamWriteBlockedByBilling`).
2. **Controle por nível (`UserRole`):**
   - `master` e `manager`: acesso completo às tools do time (leitura, criação, agendamento e edição).
   - `operator`: acesso restrito ao seu escopo dentro do time conforme regras de `app/api/v1/utils/teamAccess.ts`.
   - Não há diferenciação por `UserFunction` (`SDR` / `CLOSER`).
3. **Isolamento cross-team:** toda tool valida `resource.teamId === jwt.team_id`. Se um ID pertencer a outro time, a resposta retorna erro equivalente a `404` para não vazar existência.

---

## 3. Como usar

### Conectar um cliente MCP (Claude, ChatGPT, Cursor)

1. Acesse **Integrações** no Corretor Studio (`/[supabaseId]/integrations`) e localize o card **Conexão MCP**.
2. Copie a URL do servidor MCP: `https://<SEU_DOMINIO>/api/mcp`.
3. No cliente MCP desejado, adicione um servidor remoto (Streamable HTTP) apontando para essa URL.
4. O cliente descobrirá automaticamente os metadados OAuth em `/.well-known/oauth-protected-resource` e `/.well-known/oauth-authorization-server` e abrirá a tela `/oauth/mcp/consent`.
5. Faça login com sua conta do Corretor Studio, **selecione o time** que o agente poderá acessar e aprove os escopos.

### Revogar uma conexão

- Em **Integrações -> Conexão MCP**, clique em **Revogar acesso** ao lado do cliente conectado.
- O grant é marcado como revogado (`revokedAt`), invalidando imediatamente novas chamadas com aquele token.

### Catálogo de tools da v1

| Domínio | Tool | O que faz | Escopo |
| --- | --- | --- | --- |
| **Time** | `studio_list_my_teams` | Retorna apenas o time vinculado ao token (`id`, `name`, `role`) | Autenticado |
| **CRM** | `studio_create_lead` | Cria um novo lead no time via `LeadUseCase` | `leads:write` |
| **CRM** | `studio_get_lead` | Consulta dados e status atual de um lead do time | `leads:read` |
| **CRM** | `studio_list_leads` | Lista leads do time com paginação e filtro opcional por status | `leads:read` |
| **Calendário** | `studio_list_available_slots` | Lista horários disponíveis do time/closers para agendamento | `meetings:read` |
| **Calendário** | `studio_list_meetings` | Lista agendamentos do time em um período (`dateFrom`, `dateTo`) | `meetings:read` |
| **Calendário** | `studio_schedule_meeting` | Cria agendamento de reunião para um lead | `meetings:write` |
| **Calendário** | `studio_update_meeting` | Atualiza ou reagenda reunião existente | `meetings:write` |
| **Calendário** | `studio_cancel_meeting` | Cancela agendamento existente | `meetings:write` |
| **Simulador** | `studio_simulate_plans` | Simula opções de planos de saúde por vidas/idades/UF/acomodação | `simulator:read` |
| **Simulador** | `studio_search_plan_providers` | Busca operadoras disponíveis no catálogo | `simulator:read` |
| **Simulador** | `studio_get_plan_table_detail` | Retorna detalhes e faixas de uma tabela de plano (`chave`) | `simulator:read` |

### Testar localmente com MCP Inspector

Após a implementação das Fases 1 e 2:

```bash
npx @modelcontextprotocol/inspector
```

Aponte o Inspector para `http://localhost:3000/api/mcp` usando transporte **Streamable HTTP** com OAuth habilitado.

---

## 4. Como implementar

A implementação segue 5 fases incrementais na branch `feat/mcp-oauth-server` (detalhadas em [03-backend.md](../DOC/Implementation/mcp-oauth-server/03-backend.md) e [02-frontend.md](../DOC/Implementation/mcp-oauth-server/02-frontend.md)):

### Passo 1 — Schema, env vars e bypass no proxy
- Adicionar `McpOAuthClient`, `TeamMcpOAuthGrant` e `McpOAuthAuthorizationCode` em `prisma/schema.prisma`.
- Gerar migration com `bun run db:migrate:from-prisma` e atualizar `prisma/erd/diagram.md`.
- Registrar `MCP_OAUTH_JWT_SECRET` e `MCP_OAUTH_ISSUER` em `lib/env/catalog.ts`, `.env.example` e `.env.test.example`.
- Liberar bypass de sessão em `proxy.ts` para `/api/mcp`, `/api/oauth/mcp/*` e `/.well-known/oauth-*`.

### Passo 2 — Camada OAuth 2.1 e consentimento
- Implementar `lib/mcp/auth/jwt.ts` (HS256) e `lib/mcp/auth/getMcpAccess.ts`.
- Criar `app/.well-known/oauth-protected-resource/route.ts` e `app/.well-known/oauth-authorization-server/route.ts`.
- Criar `/api/oauth/mcp/register` (DCR), `/api/oauth/mcp/authorize` (PKCE S256) e `/api/oauth/mcp/token`.
- Criar o briefing de design (`design/oauth-mcp-consent.md` pelo `screen-design-gate`) e a página `app/oauth/mcp/consent/page.tsx`.

### Passo 3 — Servidor MCP e tools (CRM, Calendário e Simulador)
- Instalar `@modelcontextprotocol/sdk` e criar `app/api/mcp/route.ts` com `export const maxDuration = 60` (sem `// @ts-nocheck`).
- Registrar cada tool em `lib/mcp/tools/` com schemas Zod claros, `annotations` (`title`, `readOnlyHint`, `destructiveHint`) e mensagens de erro acionáveis para o agente.
- Reutilizar exclusivamente `LeadUseCase`, `LeadScheduleUseCase`, `LeadScheduleService`, `TeamScheduleSettingsUseCase` e `PlanSimulatorUseCase`.

### Passo 4 — Feature gate e UI em Integrações
- Adicionar `STUDIO_MCP: "studio-mcp"` em `lib/features/feature-slugs.ts`, migration `seed-studio-mcp` e entrada em `prisma/seed-backoffice-products.ts`.
- Criar `GET / DELETE /api/v1/integrations/mcp/route.ts`.
- Criar o briefing (`design/integrations-mcp-card.md`) e o componente `McpIntegration.tsx` em `app/[supabaseId]/integrations/`.

### Passo 5 — Validação e governança
Antes de concluir qualquer entrega de código:

```bash
bun run typecheck
bun run lint
bun run governance:check
bun run governance:check-e2e-pages
bun run governance:check-responsive
bun run governance:check-api-masking
bun run lint:pt-br:strict
bun run design:check
```

E executar os testes unitários/integração na stack de containers (`bun run test:compose:unit`, `bun run test:compose:integration`).
