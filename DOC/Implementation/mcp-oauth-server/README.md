# Documentação de implementação — `Corretor Studio MCP` e `Backoffice Studio MCP`

Documentação de planejamento e especificação da feature na branch `feat/mcp-oauth-server`.

## Índice

- [01-feature.md](./01-feature.md) — Visão dos dois MCPs, comparativo, fases, riscos e fontes
- [spec-backend.md](./spec-backend.md) — SPEC de backend (`Corretor Studio MCP` + catálogo completo do `Backoffice Studio MCP`)
- [spec-frontend.md](./spec-frontend.md) — SPEC de frontend (consentimentos OAuth, card em Integrações e página dedicada no Backoffice)
- [02-frontend.md](./02-frontend.md) — Notas de implementação de frontend e gates
- [03-backend.md](./03-backend.md) — Notas de implementação de backend e gates
- [04-progresso.md](./04-progresso.md) — Estado da entrega, auditoria, registro cronológico e gates raiz
- [05-decisoes.md](./05-decisoes.md) — Registro de decisões (D1 a D6)
- [docs/MCP_CORRETOR_STUDIO.md](../../../docs/MCP_CORRETOR_STUDIO.md) — Guia completo: o que é o MCP, como funciona, como usar e como implementar

## Estado das SPECs por capacidade

| Tela ou capacidade | Backend | Frontend | Integração funcional |
| --- | --- | --- | --- |
| Documentação e guia dos dois MCPs | Localmente | Localmente | Não iniciado |
| `Corretor Studio MCP`: OAuth 2.1 + Consentimento (`/oauth/mcp/consent`) | Não iniciado | Não iniciado | Não iniciado |
| `Corretor Studio MCP`: Endpoint `/api/mcp` + tools `studio_*` (CRM, Calendário, Simulador) | Não iniciado | — | Não iniciado |
| `Corretor Studio MCP`: Feature `studio-mcp` (filha de `integration`) + UI em Integrações | Não iniciado | Não iniciado | Não iniciado |
| `Backoffice Studio MCP`: OAuth 2.1 + Consentimento (`/backoffice/oauth/mcp/consent`) | Não iniciado | Não iniciado | Não iniciado |
| `Backoffice Studio MCP`: Endpoint `/api/backoffice/mcp` + catálogo completo `backoffice_*` | Não iniciado | — | Não iniciado |
| `Backoffice Studio MCP`: Página dedicada em `app/backoffice/(app)/integracoes/mcp/` | Não iniciado | Não iniciado | Não iniciado |
