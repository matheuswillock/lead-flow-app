# Briefing: tela de autorização da conexão MCP (`/oauth/mcp/consent`)

**Status:** aprovado pelo usuário em 2026-12-14. Implementação autorizada.  
**Superfície:** `app` (fluxo interno autenticado fora da sidebar, modo `Operate`, sem blur nem orbs; usa tokens semânticos de `DESIGN.md` em light e dark).  
**Rota alvo:** `app/oauth/mcp/consent/` (`page.tsx`, `loading.tsx`, `features/{context,services,container,components}`).  
**Spec de referência:** `specs/corretor-studio-mcp.md` e `specs/corretor-studio-mcp/oauth.md` (Obsidian vault).

---

## 1. Propósito

Permitir que o usuário autenticado no Corretor Studio revise quem está solicitando acesso via MCP, entenda exatamente quais permissões de leitura e escrita estão sendo pedidas, escolha **1 ou mais times** (com configuração granular opcional de escopos por time) e autorize ou recuse a conexão com segurança.

Sucesso: o usuário reconhece imediatamente o aplicativo solicitante e a conta logada, consegue revisar permissões sem jargão técnico excessivo, autoriza os times desejados em poucos cliques (ou configura escopos por time) e conclui a decisão com clareza.

---

## 2. Usuário e contexto

- **Quem:** usuário autenticado do Corretor Studio (gestor, master, SDR ou closer) conectando um cliente de IA externo (ex.: Claude, Cursor, ChatGPT, Antigravity) ao seu workspace.
- **Onde:** desktop (após iniciar o fluxo OAuth no cliente MCP) ou mobile (a partir de 360 px).
- **Estado de espírito:** cauteloso e focado em segurança — precisa confirmar **qual conta** está conectando, **o que** o cliente poderá ler/alterar e **quais times** ficarão expostos antes de clicar em "Permitir acesso".

---

## 3. Conteúdo e dados

### Coluna esquerda — Identidade e contexto da solicitação
1. **Conexão visual cliente ↔ usuário:** ícone/monograma do cliente MCP solicitante + ícone `ArrowLeftRight` (Lucide) + `Avatar` (com `AvatarFallback`) do usuário autenticado.
2. **Título principal:** `<NomeDoCliente> está solicitando acesso ao MCP do Corretor Studio com sua conta` (fallback: `Cliente MCP`).
3. **Descrição e aviso de confiança:** informa o domínio/origem do cliente (quando informado via `client_uri`), sinaliza quando se trata de cliente externo não verificado pelo Corretor Studio, orienta a revisar as permissões e escolher os times, e lembra que o acesso pode ser revogado a qualquer momento em Integrações.
4. **Card da conta autenticada:** nome completo (`fullName`), papel/identificador, e-mail (`email`) e botão de ação `Trocar de conta` (`LogOut`, encerra sessão atual e redireciona para `/sign-in?next=...` preservando os parâmetros OAuth da URL).

### Coluna direita — Permissões, seleção de times e decisão
1. **Bloco `Conta`:**
   - `KeyRound`: `Confirmar sua identidade e fazer login.`
   - `Eye`: `Ler seus dados de usuário no Corretor Studio.`
2. **Bloco `Time` (grupos expansíveis via `Accordion`):**
   - `Pencil`: `Permissões de leitura e escrita` + `Badge` com contagem de ações/escopos · ao expandir, lista os recursos agrupados (Leads: criar, editar, excluir; Tarefas: criar, atualizar, cancelar; Reuniões: agendar, atualizar, cancelar; Anexos: enviar, excluir).
   - `Eye`: `Permissões somente leitura` + `Badge` com contagem · ao expandir, lista os recursos de leitura (Times autorizados, Leads, Tarefas, Reuniões, Anexos).
3. **`Separator`**
4. **Bloco `Autorize pelo menos um time`:**
   - Cabeçalho com contagem de times autorizados (`N autorizado(s)` ou `Todos os times atuais e futuros`).
   - Controle rápido `Acesso a todos os times atuais e futuros` (`Checkbox`) para autorizar todos os times ativos de uma vez.
   - Campo de busca (`Input` com ícone `Search`, placeholder `Buscar times`).
   - Lista de times retornados por `GET /api/q/teams`:
     - Indicador visual do time (badge/ponto com token semântico), nome do time e papel do usuário no time.
     - Status: `Badge` `Autorizado` (`--semantic-success-surface` / `--semantic-success`) quando selecionado; ou `Assinatura inativa` (`--semantic-warning-surface` / `--semantic-warning`) quando `!team.isAccessible` (linha bloqueada para autorização).
     - Botão `Configurar` por time acessível: transiciona inline no painel direito (espelhando o fluxo da Vercel) para a sub-view `Configurar <Cliente> nos seus times`, com toggle `Acesso a todos os times atuais e futuros`, caixa de chips removíveis dos times selecionados, lista clicável de times específicos, accordion de escopos granulares (`leads`, `tasks`, `meetings`, `attachments`), bloco de perigo `Revogar acesso` e botões `Voltar` / `Salvar alterações`.
5. **Footer de ações da coluna direita:**
   - Botão secundário (`variant="outline"`): `Recusar` (redireciona para `redirect_uri?error=access_denied&state=...` no fluxo OAuth real, ou retorna para `/${supabaseId}/integrations` em acesso direto).
   - Botão primário (`variant="default"`, `--btn-primary-bg` laranja de `DESIGN.md`): `Permitir acesso` (desabilitado enquanto nenhum time estiver autorizado ou durante envio).

### Faixas realistas de dados
- Times do usuário: de 0 (estado vazio) a 20+ times (lista com altura máxima controlada e rolagem interna para manter os botões de decisão sempre acessíveis).
- Nome do time / nome do cliente: 4 a 60 caracteres, com truncamento seguro (`truncate`) sem quebrar em 360 px.

---

## 4. Estados

| Estado | Comportamento |
| --- | --- |
| Carregando sessão, perfil ou times | `loading.tsx` e `Skeleton` estrutural espelhando as 2 colunas, sem layout shift |
| Usuário não autenticado | `proxy.ts` redireciona para `/sign-in?next=/oauth/mcp/consent?...` preservando os query params OAuth |
| Fluxo sem parâmetros OAuth (acesso direto/preview) | Exibe banner discreto informando modo de pré-visualização com parâmetros padrão (`Cliente MCP`), permitindo testar toda a interação de seleção e configuração de times |
| Usuário sem times | Estado vazio orientando que é necessário participar de ao menos um time ativo para autorizar o MCP |
| Busca sem correspondência | Mensagem clara `"Nenhum time encontrado"` com botão `"Limpar busca"` |
| Time com assinatura inativa | Exibido na lista como bloqueado (`Assinatura inativa`), não selecionável, com explicação objetiva |
| Erro ao carregar perfil/times | Card/alerta de erro com botão `"Tentar novamente"` |
| Submissão em andamento (`Permitir acesso` / `Recusar`) | Trava no primeiro clique, desabilita ambos os botões e exibe feedback no botão acionado |
| Decisão concluída (pronto para API OAuth) | Quando conectado à futura rota `/api/oauth/mcp/authorize` ou `redirect_uri`, redireciona com `code`/`state` ou `error=access_denied`; enquanto o backend OAuth da Fase 1 não existe, dispara o callback contratual de service (`submitConsent` / `denyConsent`) com feedback claro via `sonner` / estado de conclusão |

---

## 5. Direção visual e restrições (`DESIGN.md` + `PRODUCT.md`)

- **Estrutura de referência:** layout fiel ao card dividido em 2 colunas da tela de consentimento MCP da Vercel (coluna esquerda fixa de contexto/conta, coluna direita com permissões dobráveis, busca de times, badge de autorizado, ação `Configurar` e barra inferior `Recusar` / `Permitir acesso`), centralizado na viewport (`min-h-svh`).
- **Tokens e identidade:** 100% aderente a `DESIGN.md` — light e dark automáticos via tokens semânticos (`--background`, `--card`, `--surface-1`, `--border`, `--foreground`, `--muted-foreground`, `--semantic-success-*`, `--semantic-warning-*`), fonte `Poppins`, CTA primário laranja (`--btn-primary-bg`), bordas `rounded-xl`/`rounded-2xl`, ícones exclusivamente `lucide-react`.
- **Proibições:** sem hex hardcoded, sem `dark:` manual, sem blur/orbs (superfície `app`), sem emojis, sem Title Case, sem `space-y-*`/`space-x-*`, sem chamadas a `/api/v1` direto no browser (usar `API_CLIENT_BASE` de `@/lib/route-map`).
- **Responsividade:** mobile-first a partir de 360 px (empilha coluna esquerda acima da direita com espaçamento limpo; em `lg:` exibe split de 2 colunas com largura máxima ~960px, equivalente proporcional ao card da Vercel).

---

## 6. Escopo e fora de escopo

### No escopo agora
- Rota `/oauth/mcp/consent` seguindo `page -> context -> service` e `page -> container -> context`.
- Inclusão de `/oauth/mcp/consent` em `SESSION_REQUIRED_PAGE_ROUTES` (`lib/proxy/route-access.ts`) com preservação de query string no redirect em `proxy.ts`.
- Integração real de leitura de usuário autenticado (`GET /api/q/profiles/[supabaseId]` + `AuthContext`) e times (`GET /api/q/teams`).
- Interface de serviço tipada (`IMcpConsentService`) pronta para plugar na API OAuth da Fase 1 quando implementada.
- Testes unitários da lógica de seleção/filtragem/contrato e spec E2E + verificação responsiva (375 px e 1440 px).

### Fora de escopo neste momento
- Criação das tabelas Prisma `McpOAuthClient` / `TeamMcpOAuthGrant`.
- Implementação dos endpoints `/api/oauth/mcp/*`, `/.well-known/oauth-*` e `/api/mcp`.
- Card de gestão de grants em `IntegrationsContainer` (Fase 4).

---

## 7. Validação prevista após implementação

Conforme `screen-design-gate`:
1. Sequência `impeccable` (`harden`, `clarify`, `adapt`, `typeset`, `colorize`, `polish`) sobre `app/oauth/mcp/consent/`.
2. `bun run design:check`, `bun run typecheck`, `bun run lint`, `bun run governance:check`, `bun run governance:check-e2e-pages`, `bun run governance:check-responsive`, `bun run governance:check-api-masking`, `bun run lint:pt-br:strict`.
3. Verificação renderizada em navegador real em 375 px e 1440 px cobrindo estados loading, vazio, erro e interação de busca/seleção/configuração.

---

## Aprovação

- [x] Briefing aprovado pelo usuário em 2026-12-14. Alterações pedidas: nenhuma (escopo, multi-time com Configurar e tokens DESIGN.md confirmados).
