# MCP Corretor Studio e Backoffice Studio MCP (OAuth 2.1)

## Por que a feature existe

Corretores, gestores e a equipe interna de operação (Backoffice) utilizam assistentes de IA (Claude, ChatGPT, Cursor e runtimes como Hermes) no dia a dia. Hoje o Corretor Studio e o Backoffice só expõem suas operações via interface web autenticada por sessão Supabase ou webhooks pontuais.

Esta especificação define **dois servidores MCP (Model Context Protocol) distintos e isolados**, ambos autenticados via **OAuth 2.1 (PKCE + Dynamic Client Registration)** e reutilizando diretamente os UseCases e Services existentes (`agents.md`):

1. **`Corretor Studio MCP`** (produto, escopado por time): para usuários do Corretor Studio (`master`, `manager`, `operator`), com slug próprio `studio-mcp` filho de Integrações (`integration`) e tela em `app/[supabaseId]/integrations/`.
2. **`Backoffice Studio MCP`** (operação interna, exclusivo do Backoffice): invisível para usuários do produto, acessível apenas a usuários com papel `backoffice`, com tela dedicada em `app/backoffice/(app)/integracoes/mcp/` e catálogo completo de tools operacionais do Backoffice.

## Comparativo entre os dois servidores MCP

| Dimensão | `Corretor Studio MCP` | `Backoffice Studio MCP` |
| --- | --- | --- |
| **Público-alvo** | Usuários do produto (`master`, `manager`, `operator`) | Apenas equipe interna (`isBackofficeRole`) |
| **Nome do conector** | `Corretor Studio MCP` | `Backoffice Studio MCP` |
| **Prefixo das tools** | `studio_*` | `backoffice_*` |
| **Endpoint MCP** | `POST /api/mcp` | `POST /api/backoffice/mcp` |
| **Endpoints OAuth** | `/api/oauth/mcp/*` e `/oauth/mcp/consent` | `/api/oauth/backoffice-mcp/*` e `/backoffice/oauth/mcp/consent` |
| **Escopo do token** | `team_id` + `profile_id` (um time por conexão) | `profile_id` + `role: "backoffice"` (sem `team_id` fixo) |
| **Feature gating** | Slug `studio-mcp` (`PUBLIC`), filha de `integration` | Exclusivo Backoffice (sem exposição no produto) |
| **Tela de gestão** | `app/[supabaseId]/integrations/` | `app/backoffice/(app)/integracoes/mcp/` |

## O que a feature implementa

| Fase | Escopo | Estado |
| --- | --- | --- |
| Fase 0 — Documentação e arquitetura | Especificação dos dois MCPs, catálogo completo de tools, decisões, gates e guia | Localmente |
| Fase 1 — Schema, env, proxy e OAuth 2.1 | Tabelas OAuth (`McpOAuthClient`, `TeamMcpOAuthGrant`, `BackofficeMcpOAuthGrant`, códigos PKCE), `lib/mcp/auth/*`, rotas OAuth/well-known dos dois MCPs, páginas de consentimento e bypass em `proxy.ts` | Não iniciado |
| Fase 2 — `Corretor Studio MCP` (Read + Write) | `POST /api/mcp` com tools `studio_*` de CRM, Calendário e Simulador de planos | Não iniciado |
| Fase 3 — `Backoffice Studio MCP` (Catálogo completo) | `POST /api/backoffice/mcp` com todas as tools `backoffice_*` cobrindo clientes, assinaturas, pagamentos, leads, agenda, e-mail, WhatsApp/bot, radar, planos, contratos, backups e governança | Não iniciado |
| Fase 4 — Feature `studio-mcp` e telas UI | Slug `studio-mcp` filho de `integration`, card em `app/[supabaseId]/integrations/` e página dedicada em `app/backoffice/(app)/integracoes/mcp/` | Não iniciado |
| Fase 5 — Testes, hardening e validação | Testes unitários/integração, MCP Inspector, `typecheck`, `lint`, `governance:check` e `design:check` | Não iniciado |

## Decisões

Ver detalhamento completo em [05-decisoes.md](./05-decisoes.md):

- **D1:** Autenticação 100% OAuth 2.1 (PKCE S256 + DCR) para ambos os servidores MCP.
- **D2:** Recorte inicial do `Corretor Studio MCP` focado em CRM (criar lead, ver status, ver todos os leads), Calendário (horários disponíveis, agendar, atualizar e cancelar) e Simulador de planos.
- **D3:** Controle de acesso no `Corretor Studio MCP` separado por nível (`master`, `manager`, `operator` via `UserRole`), e não por função (`SDR`/`CLOSER`).
- **D4:** Branch dedicada `feat/mcp-oauth-server` criada a partir de `origin/develop`.
- **D5:** Reuso obrigatório dos UseCases e Services existentes (`Route -> UseCase -> [Service] -> Repository`).
- **D6:** Separação em dois servidores MCP com nomes distintos (`Corretor Studio MCP` e `Backoffice Studio MCP`), isolamento total do MCP de Backoffice, tela dedicada em cada contexto e slug `studio-mcp` filho de `integration` no produto.

## Fora de escopo

- Tokens estáticos (`TeamMcpToken` / PAT) para qualquer um dos MCPs.
- Exposição de tools de Backoffice no `Corretor Studio MCP` ou visibilidade do `Backoffice Studio MCP` para usuários não-backoffice.
- Widgets MCP (`build-mcp-app` / iframes) — respostas em JSON estruturado e texto.
- Subprojeto Vercel separado.

## Riscos

- **Escalação de privilégio no `Backoffice Studio MCP`:** qualquer falha na validação de `isBackofficeRole` no consentimento, no endpoint `/api/oauth/backoffice-mcp/*` ou em `getBackofficeMcpAccess` exporia operações administrativas globais. Deve falhar fechado (`403`) em todas as camadas.
- **Limites de tipo no TypeScript (`TS2589`):** usar `@modelcontextprotocol/sdk` diretamente com schemas modulares por domínio, evitando `// @ts-nocheck`.
- **Vazamento cross-team no `Corretor Studio MCP`:** toda tool `studio_*` deve validar `resource.teamId === jwt.team_id` e retornar `404` quando pertencer a outro time.
- **Tools destrutivas no Backoffice:** operações como exclusão de usuário/conta, alteração de billing, estorno/baixa externa e disparo em massa exigem `destructiveHint: true` e confirmação explícita.

## Fontes

- PR #219: `origin/claude/mcp-corretor-studio-bclgu` (commit `3ad90489d`)
- Vault Obsidian: `Corretor studio/Specs/Produto/Corretor Studio MCP/index.md` e `specs/corretor-studio-mcp/*`
- UseCases de produto e backoffice em `app/api/useCases/` e rotas em `app/api/v1/` e `app/api/v1/backoffice/`
