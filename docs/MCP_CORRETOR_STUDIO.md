# MCP no Corretor Studio (`Corretor Studio MCP` e `Backoffice Studio MCP`) — O que é, como funciona, como usar e como implementar

Este guia consolida a visão de produto e engenharia dos **dois servidores MCP (Model Context Protocol)** do ecossistema Corretor Studio, alinhados à arquitetura do repositório (`agents.md`) e às especificações em [DOC/Implementation/mcp-oauth-server/](../DOC/Implementation/mcp-oauth-server/README.md).

---

## 1. O que é o MCP e por que temos dois servidores distintos

O **MCP (Model Context Protocol)** é um protocolo aberto que permite que assistentes e agentes de IA (Claude, ChatGPT, Cursor e o runtime Hermes) descubram e executem ferramentas (`tools`) estruturadas de forma segura.

Para isolar completamente o uso pelos clientes do produto das operações administrativas internas, o projeto define **dois servidores MCP independentes com nomes diferentes**:

| Característica | `Corretor Studio MCP` | `Backoffice Studio MCP` |
| --- | --- | --- |
| **Quem usa** | Usuários do produto (`master`, `manager`, `operator`) | Apenas equipe interna (`isBackofficeRole`) |
| **Visibilidade** | Tela em **Integrações** (`app/[supabaseId]/integrations/`), controlada pelo slug `studio-mcp` (filho de `integration`) | Página dedicada em `app/backoffice/(app)/integracoes/mcp/`, invisível para usuários do produto |
| **Endpoint MCP** | `POST /api/mcp` | `POST /api/backoffice/mcp` |
| **Fluxo OAuth 2.1** | `/api/oauth/mcp/*` e `/oauth/mcp/consent` | `/api/oauth/backoffice-mcp/*` e `/backoffice/oauth/mcp/consent` |
| **Escopo do JWT** | Fixado em **um time** (`team_id` + `profile_id`) | Escopo global administrativo (`profile_id` + `role: "backoffice"`) |
| **Prefixo das tools** | `studio_*` | `backoffice_*` |

---

## 2. Como funciona

### Fluxo OAuth 2.1 (PKCE S256 + DCR)

Ambos os servidores rodam no mesmo deploy Next.js/Vercel de forma stateless (`StreamableHTTPServerTransport`), sem tokens estáticos em URL:

```mermaid
sequenceDiagram
  participant Client as Cliente MCP (Claude / Cursor)
  participant OAuth as /api/oauth/(mcp|backoffice-mcp)/*
  participant Consent as Consentimento (Produto ou Backoffice)
  participant Supabase as Sessão Supabase
  participant MCP as /api/(mcp|backoffice/mcp)
  participant UC as UseCases / Services

  Client->>OAuth: 1. POST /register (DCR)
  Client->>OAuth: 2. GET /authorize (PKCE S256)
  OAuth->>Consent: 3. Redireciona para consentimento
  Consent->>Supabase: 4. Valida sessão e papel do usuário
  Consent->>OAuth: 5. Emite authorization_code
  Client->>OAuth: 6. POST /token (code + code_verifier)
  OAuth-->>Client: 7. access_token JWT
  Client->>MCP: 8. tools/call (Authorization: Bearer JWT)
  MCP->>UC: 9. Valida grant/papel/billing e executa UseCase
  UC-->>MCP: 10. Output estruturado
```

### Regras de segurança e autorização

- **`Corretor Studio MCP` (`getMcpAccess`):**
  - Valida assinatura do JWT, grant ativo (`TeamMcpOAuthGrant`), membership ativa, assinatura (`isAccountSubscriptionActive`) e billing (`isTeamWriteBlockedByBilling`).
  - Controle de acesso separado por nível (`master`, `manager`, `operator`), nunca por função (`SDR`/`CLOSER`).
  - Toda operação valida `resource.teamId === jwt.team_id` (retornando `404` para recursos de outros times).
- **`Backoffice Studio MCP` (`getBackofficeMcpAccess`):**
  - Exige `isBackofficeRole(profile.role)` no consentimento, na emissão de token e em cada `tools/call` (falha fechado com `403`).
  - Verifica grant ativo em `BackofficeMcpOAuthGrant`.

---

## 3. Como usar

### Conectar o `Corretor Studio MCP` (usuários do produto)

1. Acesse **Integrações** no Corretor Studio (`/[supabaseId]/integrations`) — disponível para quem tem acesso à funcionalidade `studio-mcp` (filha de `integration`).
2. Copie a URL `https://<SEU_DOMINIO>/api/mcp` e cadastre no seu cliente MCP (Claude, ChatGPT ou Cursor).
3. Na tela `/oauth/mcp/consent`, faça login, **selecione um time** e aprove os escopos.
4. Para desconectar, clique em **Revogar acesso** no card do `Corretor Studio MCP` em Integrações.

#### Tools do `Corretor Studio MCP` (`studio_*`)

- **Time:** `studio_list_my_teams`
- **CRM:** `studio_create_lead`, `studio_get_lead` (inclui status), `studio_list_leads`, `studio_update_lead` (nome, e-mail, telefone), `studio_delete_lead` (move o lead para a lixeira por 30 dias e depois o apaga definitivamente; limite de 5 exclusões em 5 minutos, com pausa de 15 minutos ao atingi-lo; escopo `leads:write`; mesmas barreiras da rota REST: função do membro e autorização do lead; exige `confirmLeadCode` igual ao código do lead, depois de o agente mostrar nome e código ao usuário e receber autorização explícita; grava `AuditLog` `LEAD`/`DELETE` antes de excluir, e a exclusão é abortada se a auditoria falhar)
- **Calendário:** `studio_list_available_slots`, `studio_list_meetings`, `studio_schedule_meeting`, `studio_update_meeting`, `studio_cancel_meeting`

**Fluxo de agendamento (para agentes):** `studio_schedule_meeting` só funciona se o lead tiver e-mail e se houver um closer (`closerId`, ou o closer já definido no lead). Sem e-mail, a tool devolve erro: peça o e-mail ao usuário, chame `studio_update_lead` e agende de novo. Os UUIDs dos closers vêm em `perCloser` de `studio_list_available_slots`. `studio_update_meeting` só altera reunião existente; sem agendamento, devolve erro apontando para `studio_schedule_meeting`.
- **Simulador de planos:** `studio_simulate_plans`, `studio_search_plan_providers`, `studio_get_plan_table_detail`

### Conectar o `Backoffice Studio MCP` (exclusivo Backoffice)

1. Acesse a página dedicada no Backoffice: `/backoffice/integracoes/mcp` (`app/backoffice/(app)/integracoes/mcp/page.tsx`).
2. Copie a URL `https://<SEU_DOMINIO>/api/backoffice/mcp` e configure no seu cliente MCP.
3. Autentique-se com sua conta `backoffice` em `/backoffice/oauth/mcp/consent`.
4. Para revogar, utilize a própria tela `/backoffice/integracoes/mcp`.

#### Tools do `Backoffice Studio MCP` (`backoffice_*`)

Cobre todos os domínios operacionais de Backoffice descritos em [spec-backend.md](../DOC/Implementation/mcp-oauth-server/spec-backend.md):
- **Clientes, usuários e governança:** clientes, usuários, membros, escopos Google, contas/ícones, acesso operacional, sponsors autorizados, solicitações de exclusão e anatemas.
- **Assinaturas e financeiro:** painel de assinaturas, change orders, pagamentos, baixa externa, reconciliação incremental, adesões e provedores de pagamento.
- **Catálogo:** produtos, feature grants, planos de saúde e precificação.
- **CRM e agenda:** leads, ofertas, quick entry, demo lead, extração de leads, regras e gates de transição, disponibilidade, agendamentos e compartilhamento.
- **Formulários e contratos:** formulários públicos, templates e versões de contrato.
- **Comunicação e automação:** campanhas/templates/contatos/disparos/analytics/saúde de envio de e-mail, WhatsApp, Meta webhook, Studio Bot, Bot AI, Bethânia e event notifier.
- **Operação e monitoramento:** Radar (engajamento e throughput), backups de banco e execuções/disparo de cron.

---

## 4. Como implementar

Siga o roadmap detalhado em [03-backend.md](../DOC/Implementation/mcp-oauth-server/03-backend.md) e [02-frontend.md](../DOC/Implementation/mcp-oauth-server/02-frontend.md):

1. **Fase 1 (Infra OAuth + Schema + Proxy):** criar `McpOAuthClient`, `TeamMcpOAuthGrant`, `BackofficeMcpOAuthGrant` e `McpOAuthAuthorizationCode` no Prisma, registrar `MCP_OAUTH_JWT_SECRET` e `MCP_OAUTH_ISSUER` em `lib/env/catalog.ts` e liberar bypass no `proxy.ts`.
2. **Fase 2 (`Corretor Studio MCP`):** implementar `POST /api/mcp` com `@modelcontextprotocol/sdk` (sem `// @ts-nocheck`) delegando a `LeadUseCase`, `LeadScheduleUseCase`, `LeadScheduleService`, `TeamScheduleSettingsUseCase` e `PlanSimulatorUseCase`.
3. **Fase 3 (`Backoffice Studio MCP`):** implementar `POST /api/backoffice/mcp` com o catálogo `backoffice_*` protegido por `getBackofficeMcpAccess`.
4. **Fase 4 (Feature slug + UIs):** registrar `STUDIO_MCP: "studio-mcp"` filho de `integration`, criar os briefings em `design/` pelo `screen-design-gate` e implementar as telas em `app/[supabaseId]/integrations/` e `app/backoffice/(app)/integracoes/mcp/`.
5. **Fase 5 (Validação):** executar `typecheck`, `lint`, `governance:check*`, `lint:pt-br:strict`, `design:check` e suítes no `podman compose`.
