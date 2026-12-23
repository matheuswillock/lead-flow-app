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

- `KEEP_STACK=1 bun run test:compose:unit` (inclui `next build` + suíte unitária completa em container): **exit 0** (7698/7698 no lote anterior e 158/158 no lote de UI após bootstrap server-side).
- `bunx tsc --noEmit` (em container, `NODE_OPTIONS=--max-old-space-size=8192`): **exit 0**.
- `bun run lint` (em container): **exit 0** (zero erros e zero warnings em `app/oauth/mcp/**`).
- `bun run test:proxy` (em container): **exit 0** (`89 pass, 0 fail, 197 expect() calls`).
- `bunx playwright test e2e/specs/product/mcp-oauth-consent.spec.ts --reporter=list` (em container contra `next start`): **exit 0** (`6 passed` — redirect preservando query `next`, toggle de todos os times atuais e futuros, sub-view inline `Configurar` com chips/lista/escopos/`Revogar acesso`, `Recusar` real com redirect `error=access_denied&state=...`, `Trocar de conta` com logout server-side + limpeza de sessão, fluxo PKCE `GET`/`POST /api/oauth/mcp/consent` com redirect `code` + `state`, e `runResponsiveChecks` em `360 px` / `375 px` + `prefers-reduced-motion`).
- Inspeção visual renderizada via Playwright em `1440×900` (visão principal dark/light, `Configurar` específico e `Configurar` todos os times) e `375×812` (visão principal + `Configurar`).
- `bun run design:check`, `governance:check`, `governance:check-e2e-pages`, `governance:check-responsive`, `governance:check-api-masking`, `governance:check-ui`, `lint:pt-br:strict`: **exit 0**.
- `bun test app/oauth/mcp/consent/features/context/mcpConsentHelpers.test.ts lib/auth/safe-return-path.test.ts lib/proxy/route-access.test.ts scripts/check-ui-implementation.test.ts`: **exit 0** (`66 pass, 0 fail, 133 expect() calls`).

## O que não foi verificado neste escopo

- Fluxo E2E contra cliente MCP externo real com emissão de `code` direto em Postgres (o disparo real de `GET`/`POST /api/oauth/mcp/consent` foi validado em E2E com interceptação da rota HTTP na camada de navegador e contra o caso de uso `McpOAuthUseCase` na base `develop`).
- Login real via provedor remoto Supabase Auth (validado via cookie assinado E2E no stack em container).

## Tela `integrations/mcp` (redesign, briefing `design/integrations-mcp-page.md`)

Arquivo alterado: `app/[supabaseId]/integrations/features/components/McpIntegration.tsx`.

Validação executada:

- `bunx eslint` no arquivo: **exit 0**, sem warnings.
- `bun run design:check`: **exit 0** (`globals.css` alinhado ao `DESIGN.md`).
- `NODE_OPTIONS=--max-old-space-size=8192 bun run typecheck`: **exit 0**.
- Hook de design do impeccable sobre o arquivo: sem achados determinísticos.

Não executado nesta rodada:

- As seis passagens `impeccable` (harden, clarify, adapt, typeset, colorize, polish) como comandos separados. O aplicado foi o briefing e o hook de design.
- Verificação renderizada em 375 px e 1440 px, nos estados vazio, carregando e erro. `preview_start` falhou porque o stack local do Postgres (`leadflow-local-db`) já tem um container com o mesmo nome. A rota exige sessão autenticada.
- `bun run test:compose:unit`, E2E e `governance:check*`.

Decisões aplicadas (padrões recomendados no briefing, sem resposta explícita à seção 9): Claude como primeira aba; confirmação antes de revogar; ferramentas agrupadas por área com nomes técnicos recolhidos; bloco JSON e seção de desenvolvedor recolhidos. Os caminhos de menu de Claude e ChatGPT ainda precisam ser conferidos com as interfaces atuais.

### Atualização: validação renderizada no stack em container

- Stack `leadflow-test-mcp-screen-redesign-be103a` (`podman compose`, override de porta 3300 fora do repo) com `next build` do código atual.
- Captura via Playwright no container `tests` (spec temporário, removido ao final): 1440×900 e 375×812. Sem rolagem horizontal em 375 px. Console com erros de `_vercel/insights`, `speed-insights` (ruído conhecido) e dois `401` não identificados, ainda não atribuídos ao componente.
- Passagens impeccable aplicadas nesta rodada: `harden` (guarda para data inválida em "último uso", quebra de nome longo), `clarify` (rótulo "Outro cliente", "Ver página pública"), `adapt` (abas 2×2 com espaçamento no mobile, conteúdo com `mt-5`), `typeset` (`text-pretty` nos passos, `tabular-nums` na contagem), `polish` (espaçamento das abas). `colorize` sem mudança: cores já são tokens e o único primário segue no botão de ação.
- Não verificado: estados de lista populada, erro e carregando (seed E2E sem conexões MCP), modo escuro, teste de foco por teclado.
