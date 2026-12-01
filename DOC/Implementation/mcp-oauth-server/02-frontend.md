# Notas de implementação — Frontend MCP Corretor Studio

Referências: [spec-frontend.md](./spec-frontend.md), [01-feature.md](./01-feature.md), [04-progresso.md](./04-progresso.md) e [05-decisoes.md](./05-decisoes.md).

## F1 — Tela de consentimento OAuth (`/oauth/mcp/consent`)

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `DOC/Implementation/mcp-oauth-server/design/oauth-mcp-consent.md`
  - `app/oauth/mcp/consent/page.tsx`
  - `app/oauth/mcp/consent/features/*` (container, context, service)
- **Gates:**
  - [ ] F1.G1: Briefing de design aprovado em `design/oauth-mcp-consent.md` antes do JSX (`screen-design-gate`).
    - CHECK: `test -f DOC/Implementation/mcp-oauth-server/design/oauth-mcp-consent.md`
    - EXPECT: Arquivo existe e aprovado antes da criação de componentes.
    - EVIDENCE: Não verificado.
  - [ ] F1.G2: Fluxo de consentimento validado com sessão Supabase, seleção de time único e redirecionamento com `code` + `state`.
    - CHECK: `bun run test:compose:e2e` (ou teste dedicado do fluxo `/oauth/mcp/consent`)
    - EXPECT: Fluxo completo sem erro de sessão ou vazamento entre times.
    - EVIDENCE: Não verificado.

## F2 — Card Conexão MCP em Integrações

- **Estado:** Não iniciado.
- **Arquivos alvo:**
  - `DOC/Implementation/mcp-oauth-server/design/integrations-mcp-card.md`
  - `app/[supabaseId]/integrations/features/components/McpIntegration.tsx`
  - `app/[supabaseId]/integrations/features/container/IntegrationsContainer.tsx`
  - `lib/features/feature-slugs.ts` (`STUDIO_MCP: "studio-mcp"`)
- **Gates:**
  - [ ] F2.G1: Briefing de design aprovado em `design/integrations-mcp-card.md` antes do JSX (`screen-design-gate`).
    - CHECK: `test -f DOC/Implementation/mcp-oauth-server/design/integrations-mcp-card.md`
    - EXPECT: Arquivo existe e aprovado antes da criação de componentes.
    - EVIDENCE: Não verificado.
  - [ ] F2.G2: `design:check`, auditoria `impeccable` e verificação renderizada via `browser-harness` concluídas.
    - CHECK: `bun run design:check`
    - EXPECT: Exit code 0 e UI validada em desktop/mobile.
    - EVIDENCE: Não verificado.
