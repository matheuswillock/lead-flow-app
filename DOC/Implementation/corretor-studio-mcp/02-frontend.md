# Gate de frontend: tela de autorização MCP (`/oauth/mcp/consent`)

**Data:** 2026-12-14  
**Superfície:** `app` (fluxo interno autenticado fora da sidebar, modo `Operate`, sem blur nem orbs)  
**Briefing aprovado:** [design/oauth-consent.md](design/oauth-consent.md)

## Revisão `impeccable` (6 etapas)

O binário `impeccable` 0.1.15 não está instalado no cache deste ambiente; todas as 6 passagens foram executadas manualmente contra `.agents/skills/impeccable/reference/{harden,clarify,adapt,typeset,colorize,polish}.md` e `.claude/skills/design-system-guard/SKILL.md`:

1. **harden:** parsing seguro de JSON não-2xx no service (`response.json().catch(() => null)`), `break-words` em títulos/descrições longas de clientes externos, validação de protocolo `http:`/`https:` em `client_uri` e `redirect_uri`, bloqueio de clique duplo em `handleAuthorize`/`handleDeny`/`handleSwitchAccount`.
2. **clarify:** rótulo de escopo personalizado explícito (`Autorizado · Somente leitura` / `Autorizado · Personalizado`), banner de pré-visualização objetivo e mensagens em PT-BR com acentuação correta.
3. **adapt:** grid responsivo `grid-cols-1 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]`, alvos de toque `>= 44×44 px` (`min-h-11`, `size-11`) inclusive no checkbox de linha inteira "Acesso a todos os times atuais e futuros", e sub-view inline `Configurar` sem estouro horizontal no mobile `360 px` / `375 px`.
4. **typeset:** `Poppins`, `tracking-tight` no `h1` (`24px`), `tabular-nums` nas contagens de permissões e times autorizados, sem Title Case.
5. **colorize:** 100% tokens semânticos de `DESIGN.md` (`--surface-1`, `--semantic-success-*`, `--semantic-warning-*`, `--semantic-info-*`, `--btn-primary-bg`), zero hex hardcoded e zero `dark:` manual.
6. **polish:** separação de `fullName` / `email` / `roleLabel` no card da conta para evitar truncamento prematuro da função, `gap-3` entre badge de contagem e chevron do accordion no mobile `375 px`, chips removíveis com foco visível e bloco destrutivo `Revogar acesso` alinhado inline na visão `Configurar`.

## Validação executada

- `KEEP_STACK=1 bun run test:compose:unit` (inclui `next build` + suíte unitária em container): **exit 0** (127 pass, 0 fail, 425 expect() calls).
- `bunx tsc --noEmit` (em container, `NODE_OPTIONS=--max-old-space-size=8192`): **exit 0**.
- `bun run lint` (em container): **exit 0**.
- `bun run test:proxy` (em container): **exit 0** (84 pass, 0 fail, 184 expect() calls).
- `bunx playwright test e2e/specs/product/mcp-oauth-consent.spec.ts --reporter=list` (em container contra `next start`): **exit 0** (5 passed — redirect preservando query `next`, toggle de todos os times atuais e futuros, sub-view inline `Configurar` com chips/lista/escopos/`Revogar acesso`, `Recusar` real com redirect `error=access_denied&state=...`, `Trocar de conta` com logout server-side + limpeza de sessão, e `runResponsiveChecks` em 360 px / 375 px + `prefers-reduced-motion`).
- Inspeção visual renderizada via Playwright em `1440×900` (visão principal dark/light, `Configurar` específico e `Configurar` todos os times) e `375×812` (visão principal + `Configurar`).
- `bun run design:check`: **exit 0**.
- `bun run governance:check`, `governance:check-e2e-pages`, `governance:check-responsive`, `governance:check-api-masking`: **exit 0**.
- `bun run lint:pt-br:strict`: **exit 0**.
- `bun test app/oauth/mcp/consent/features/context/mcpConsentHelpers.test.ts lib/auth/safe-return-path.test.ts lib/proxy/route-access.test.ts`: **exit 0** (48 pass, 0 fail).

## O que não foi verificado neste escopo

- Integração real com endpoints `/api/oauth/mcp/*` e emissão de authorization `code` (fora de escopo desta entrega; previsto na Fase 1 do MCP).
- Login real via provedor remoto Supabase Auth (validado via cookie assinado E2E no stack em container).
