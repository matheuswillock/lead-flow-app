# Notas de implementação — Frontend MCPs

Referências: [spec-frontend.md](./spec-frontend.md), [01-feature.md](./01-feature.md), [04-progresso.md](./04-progresso.md) e [05-decisoes.md](./05-decisoes.md).

## F1 — Consentimento OAuth `Corretor Studio MCP` (`/oauth/mcp/consent`)

- **Estado:** Não iniciado.
- **Arquivos alvo:** `design/oauth-mcp-consent.md`, `app/oauth/mcp/consent/page.tsx`, `app/oauth/mcp/consent/features/*`.
- **Gates:**
  - [ ] F1.G1: Briefing aprovado em `design/oauth-mcp-consent.md` antes do JSX (`screen-design-gate`).
    - CHECK: `test -f DOC/Implementation/mcp-oauth-server/design/oauth-mcp-consent.md`
    - EXPECT: Arquivo existe e aprovado antes da criação de componentes.
    - EVIDENCE: Não verificado.
  - [ ] F1.G2: Fluxo de consentimento validado com sessão Supabase, seleção de time único e redirecionamento com `code` + `state`.
    - CHECK: `bun run test:compose:e2e`
    - EXPECT: Fluxo completo sem erro de sessão ou vazamento entre times.
    - EVIDENCE: Não verificado.

## F2 — `Corretor Studio MCP` em Integrações (`app/[supabaseId]/integrations/`)

- **Estado:** Não iniciado.
- **Arquivos alvo:** `design/integrations-mcp-card.md`, `app/[supabaseId]/integrations/features/components/McpIntegration.tsx`, `app/[supabaseId]/integrations/features/container/IntegrationsContainer.tsx`, `lib/features/feature-slugs.ts` (`STUDIO_MCP: "studio-mcp"`).
- **Gates:**
  - [ ] F2.G1: Briefing aprovado em `design/integrations-mcp-card.md` antes do JSX (`screen-design-gate`).
    - CHECK: `test -f DOC/Implementation/mcp-oauth-server/design/integrations-mcp-card.md`
    - EXPECT: Arquivo existe e aprovado antes da criação de componentes.
    - EVIDENCE: Não verificado.
  - [ ] F2.G2: Feature `studio-mcp` filha de `integration` respeitada na UI; usuário sem acesso não visualiza o card.
    - CHECK: `bun run design:check`
    - EXPECT: Exit code 0 e UI validada em desktop/mobile.
    - EVIDENCE: Não verificado.

## F3 — Consentimento OAuth `Backoffice Studio MCP` (`/backoffice/oauth/mcp/consent`)

- **Estado:** Não iniciado.
- **Arquivos alvo:** `design/backoffice-oauth-mcp-consent.md`, `app/backoffice/oauth/mcp/consent/page.tsx`.
- **Gates:**
  - [ ] F3.G1: Briefing aprovado em `design/backoffice-oauth-mcp-consent.md` antes do JSX (`screen-design-gate`).
    - CHECK: `test -f DOC/Implementation/mcp-oauth-server/design/backoffice-oauth-mcp-consent.md`
    - EXPECT: Arquivo existe e aprovado.
    - EVIDENCE: Não verificado.
  - [ ] F3.G2: Usuário não-backoffice recebe bloqueio `403` antes de qualquer autorização.
    - CHECK: `bun run test:compose:e2e`
    - EXPECT: Bloqueio garantido para `master`, `manager` e `operator`.
    - EVIDENCE: Não verificado.

## F4 — Página `Backoffice Studio MCP` (`app/backoffice/(app)/integracoes/mcp/page.tsx`)

- **Estado:** Não iniciado.
- **Arquivos alvo:** `design/backoffice-integrations-mcp.md`, `app/backoffice/(app)/integracoes/mcp/page.tsx`, `app/backoffice/(app)/integracoes/mcp/features/*`, `app/backoffice/(app)/integracoes/page.tsx`.
- **Gates:**
  - [ ] F4.G1: Briefing aprovado em `design/backoffice-integrations-mcp.md` antes do JSX (`screen-design-gate`).
    - CHECK: `test -f DOC/Implementation/mcp-oauth-server/design/backoffice-integrations-mcp.md`
    - EXPECT: Arquivo existe e aprovado.
    - EVIDENCE: Não verificado.
  - [ ] F4.G2: `design:check`, auditoria `impeccable` e verificação renderizada via `browser-harness` concluídas.
    - CHECK: `bun run design:check`
    - EXPECT: Exit code 0 e página inacessível a usuários fora do backoffice.
    - EVIDENCE: Não verificado.
