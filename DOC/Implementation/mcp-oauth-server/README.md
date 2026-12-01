# Documentação de implementação — MCP Corretor Studio (OAuth 2.1)

Documentação de planejamento e especificação da feature na branch `feat/mcp-oauth-server`.

## Índice

- [01-feature.md](./01-feature.md) — Visão da feature, escopo, fases, riscos e fontes
- [spec-backend.md](./spec-backend.md) — SPEC de backend (OAuth 2.1, servidor MCP e tools de CRM, Calendário e Simulador)
- [spec-frontend.md](./spec-frontend.md) — SPEC de frontend (consentimento OAuth e card em Integrações)
- [02-frontend.md](./02-frontend.md) — Notas de implementação de frontend e gates
- [03-backend.md](./03-backend.md) — Notas de implementação de backend e gates
- [04-progresso.md](./04-progresso.md) — Estado da entrega, auditoria, registro cronológico e gates raiz
- [05-decisoes.md](./05-decisoes.md) — Registro de decisões (D1 a D5)
- [docs/MCP_CORRETOR_STUDIO.md](../../../docs/MCP_CORRETOR_STUDIO.md) — Guia completo: o que é o MCP, como funciona, como usar e como implementar

## Estado das SPECs por capacidade

| Tela ou capacidade | Backend | Frontend | Integração funcional |
| --- | --- | --- | --- |
| Documentação e guia do MCP | Localmente | Localmente | Não iniciado |
| OAuth 2.1 (`/.well-known/*`, `/api/oauth/mcp/*`) + Consentimento (`/oauth/mcp/consent`) | Não iniciado | Não iniciado | Não iniciado |
| Servidor MCP (`POST /api/mcp`) + `getMcpAccess` (`master` / `manager` / `operator`) | Não iniciado | — | Não iniciado |
| CRM (`studio_create_lead`, `studio_get_lead`, `studio_list_leads`) | Não iniciado | — | Não iniciado |
| Calendário (`studio_list_available_slots`, `studio_list_meetings`, `studio_schedule_meeting`, `studio_update_meeting`, `studio_cancel_meeting`) | Não iniciado | — | Não iniciado |
| Simulador de planos (`studio_simulate_plans`, `studio_search_plan_providers`, `studio_get_plan_table_detail`) | Não iniciado | — | Não iniciado |
| Feature gate `studio-mcp` e Card Conexão MCP em Integrações | Não iniciado | Não iniciado | Não iniciado |
