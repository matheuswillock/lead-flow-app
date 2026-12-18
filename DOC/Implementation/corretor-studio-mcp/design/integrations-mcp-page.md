# Briefing: página Corretor Studio MCP em Integrações

**Status:** rascunho aguardando aprovação do usuário. Nenhum JSX foi escrito.
**Superfície:** app autenticado (`app/[supabaseId]/integrations/mcp`).
**Modo:** Operate. A tela é de configuração e gestão. Clareza, hierarquia e próxima ação mandam; a expressão aparece nos detalhes precisos.
**Arquivos envolvidos:** `app/[supabaseId]/integrations/mcp/page.tsx`, `features/container/McpIntegrationContainer.tsx`, `app/[supabaseId]/integrations/features/components/McpIntegration.tsx` (componente real, hoje sem uso de sub-pasta própria), `features/services/mcpIntegrationService.ts`.

---

## 1. Diagnóstico da versão atual

Auditoria da tela existente (captura enviada pelo usuário e leitura do código):

1. **Jargão antes da tarefa.** O cabeçalho mostra "OAuth 2.1 (PKCE + DCR)" como badge e o cliente lê "Streamable HTTP" e "OAuth Protected Resource". O cliente final não precisa desses termos para conectar.
2. **Nenhuma ação principal.** A tela tem quatro blocos de peso parecido (tabs de conexão, lista de conexões, endpoints, tools). Não há um primeiro passo claro.
3. **A URL aparece duas vezes.** Está no JSON da aba Gemini e no bloco "Endpoints do servidor", com botões de cópia diferentes.
4. **Instruções de cliente com caminhos incertos.** "Settings → Connectors / Apps → Create" e "Manage MCP Servers" são caminhos de menu de terceiros. Eles podem estar desatualizados e precisam ser validados antes de virarem texto final.
5. **Conteúdo de desenvolvedor na frente.** A aba "Outros / Cursor" traz `npx @modelcontextprotocol/inspector`, e o JSON usa `serverUrl` no Gemini e `url` no Cursor sem explicar a diferença.
6. **Tools como lista técnica.** Quatorze linhas em `snake_case` (`studio_list_available_slots`) não respondem "o que a IA consegue fazer comigo?".
7. **Revogar sem contexto nem confirmação.** O botão "Revogar acesso" executa direto, sem confirmar. É a ação mais destrutiva da tela e a menos protegida.
8. **Colunas densas no desktop.** A coluna da direita concentra endpoints e tools; a da esquerda, tabs e conexões. Ninguém sabe por onde começar.

---

## 2. Usuário e tarefa

- **Quem:** master, manager ou operator com acesso à feature `studio-mcp`. Muitos não são técnicos. Querem usar Claude, ChatGPT ou Gemini no próprio trabalho sem ajuda de suporte.
- **Tarefa principal:** conectar um assistente de IA em menos de cinco minutos.
- **Tarefa secundária:** ver quem está conectado e revogar um acesso que não reconhece.
- **Critério de sucesso:** o usuário copia a URL, segue o passo do assistente escolhido e encontra a conexão na lista sem precisar ler termos técnicos.

---

## 3. Estrutura proposta

Fluxo de leitura de cima para baixo, em uma coluna principal. No desktop, uma coluna de referência fica à direita com informações que não bloqueiam a tarefa.

### Cabeçalho
- Link "Voltar para Integrações".
- Título: **Corretor Studio MCP**.
- Badge de status: `Beta` (quando aplicável) e, ao lado, um indicador de estado do time: "Nenhum assistente conectado" ou "N assistentes conectados".
- Uma frase de explicação em linguagem simples: *"Conecte uma IA como Claude ou ChatGPT ao seu time para consultar e atualizar leads, agenda e simulações. A IA acessa somente os times que você autorizar."*
- Link secundário "Página pública" (mantido, sem peso visual de botão primário).
- O badge "OAuth 2.1 (PKCE + DCR)" sai da frente. O detalhe técnico vai para a seção de desenvolvedor.

### Passo 1: Copie o endereço do servidor
- Bloco de destaque único, com a URL `/api/mcp` em `font-mono` e um `ButtonCopy` ao lado.
- É a única ação de cópia primária. A URL não se repete na tela.
- Texto de apoio: "Você vai colar este endereço no seu assistente."

### Passo 2: Escolha seu assistente
- Seletor segmentado com quatro opções, nesta ordem: Claude, ChatGPT, Gemini (Antigravity), Outro.
- Cada opção mostra três passos numerados curtos, em frases completas, usando os nomes de menu que o cliente confirmou.
- Assistentes com configuração em JSON (Gemini e Outro) mostram o bloco JSON dentro de um `Collapsible` fechado por padrão: "Ver configuração manual". O bloco é o caminho avançado, não o principal.
- O comando do inspector e a explicação de `serverUrl` versus `url` ficam dentro de "Ver configuração manual", com uma linha de contexto.
- Ao final de cada passo: "Na primeira conexão, você faz login e escolhe o time que vai autorizar."

### Passo 3: Autorize o time
- Texto curto, sem bloco próprio. Explica que a tela de autorização abre no navegador, pede login e pede a escolha do time.
- Não duplica a explicação do Passo 2. É um parágrafo com um link para "O que a IA pode fazer" (ver seção 3.5).

### Assistentes conectados
- Título: "Assistentes conectados neste time".
- Cada item mostra: nome do cliente, time autorizado, quem autorizou, último uso em texto relativo ("usado há 2 dias" ou "ainda não usado") e permissões em palavras ("Leads, Agenda, Simulador") no lugar do contador "5 escopos".
- Ação "Revogar acesso" abre um `AlertDialog` de confirmação. O texto da confirmação diz o que acontece: "O [cliente] perde o acesso ao time imediatamente. Você pode conectar de novo depois."
- Botão "Atualizar" mantido, como ação secundária.
- Estados: skeleton no carregamento; `Empty` com uma ação ("Conectar um assistente" rola até o Passo 1) quando vazio; alerta com "Tentar novamente" no erro.

### Coluna de referência (desktop) / final da página (mobile)

**O que a IA pode fazer.** Ferramentas agrupadas por área, com frases em português:
- **Leads:** consultar, listar, criar, atualizar e excluir (a exclusão exige confirmação explícita).
- **Agenda:** ver horários disponíveis, listar, agendar, reagendar e cancelar reuniões.
- **Simulador:** simular planos por estado e faixa etária, buscar hospitais e laboratórios credenciados, consultar regras de uma tabela.
- **Time:** consultar o time autorizado.

Um `Collapsible` "Ver nomes técnicos das ferramentas" lista os 14 nomes em `snake_case` para quem precisa.

**Para desenvolvedores.** Recolhido por padrão, contém:
- Endereço de descoberta OAuth (`/.well-known/oauth-protected-resource`), com `ButtonCopy`.
- Metadados do servidor de autorização (`/.well-known/oauth-authorization-server`).
- Transporte (Streamable HTTP) e método de autenticação (OAuth 2.1 com PKCE e DCR).

---

## 4. Estados

| Estado | Comportamento |
|---|---|
| Sem acesso ao recurso | Mantém a tela atual de bloqueio, com linguagem mais curta: "Recurso não incluído no seu plano" e botão "Ver planos disponíveis". |
| Carregando conexões | Dois `Skeleton` na lista. O restante da página não espera. |
| Vazio | `Empty` com título "Nenhum assistente conectado", texto de apoio e uma ação que leva ao Passo 1. |
| Erro | Alerta `destructive` com a mensagem do serviço e "Tentar novamente". |
| Populado | Lista descrita na seção 3, com revogação confirmada. |
| Revogando | Botão do item em estado "Revogando..." e desabilitado; os demais itens continuam ativos. |

---

## 5. Hierarquia visual e tokens

- **Um só botão primário.** O `btn-primary` laranja (`--btn-primary-bg`, #ff6900) fica em "Copiar endereço" do Passo 1. Revogar usa `variant="destructive"` apenas dentro do `AlertDialog`. A ação de revogar na lista vira `variant="ghost"` com texto de perigo, para não competir com o primário.
- **Superfícies.** Uma só camada por região, separada por espaçamento e tipografia. Sem card dentro de card, sem borda sobre borda. Hairline divisor no máximo um por região. Os passos usam um marcador numerado, não caixas.
- **Badges.** Só para status (Beta, contagem de conexões, permissões resumidas). O badge "OAuth 2.1" sai do cabeçalho.
- **Tipografia.** Poppins para título e passos; Inter para texto corrido; `font-mono` apenas para URLs e JSON.
- **Ícones Lucide.** `Bot` para o assistente, `ShieldCheck` para autorização, `Copy` via `ButtonCopy`, `Trash2` na revogação. Ícones sem texto recebem `aria-label`.
- **Componentes shadcn/ui.** `Tabs` ou seletor segmentado para os assistentes, `Collapsible` para os detalhes, `AlertDialog` para a revogação, `Empty`, `Skeleton`, `Badge`, `Button`, `ButtonCopy`.
- **Sem nova paleta.** Tokens semânticos de `DESIGN.md` apenas.

---

## 6. Responsividade

- 375 px: coluna única, ordem Cabeçalho → Passo 1 → Passo 2 → Passo 3 → Conectados → O que a IA pode fazer → Desenvolvedores. A URL do Passo 1 quebra em linha sem rolagem horizontal (`break-all` ou `overflow-wrap:anywhere` no bloco de URL).
- 1440 px: coluna principal de aproximadamente 7/12 com Passos 1 a 3 e Conectados; coluna de referência de 5/12 com "O que a IA pode fazer" e "Desenvolvedores".
- Blocos JSON com `overflow-x-auto` interno; nunca rolagem da página.

---

## 7. Copy (PT-BR)

Texto proposto. Os itens marcados com ⚠ mudam fatos ou afirmações e exigem aprovação antes do JSX.

- ⚠ Explicação do cabeçalho: "A IA acessa somente os times que você autorizar." Afirma isolamento por time, já prometido na tela atual ("isolamento estrito por time") e no consentimento.
- ⚠ Caminhos de menu de Claude e ChatGPT: a versão atual usa "Settings → Connectors → Add custom connector" e "Settings → Connectors / Apps → Create". Precisam ser conferidos com as interfaces atuais antes de publicar.
- Passo 1: "Copie o endereço do servidor" / "Você vai colar este endereço no seu assistente."
- Passo 2: "Escolha seu assistente" / "Ver configuração manual".
- Passo 3: "Na primeira conexão, você faz login e escolhe o time que vai autorizar."
- Conectados: "Assistentes conectados neste time" / "Revogue um acesso se não reconhecer o assistente."
- Confirmação de revogação: "Revogar acesso de [cliente]?" / "O assistente perde o acesso ao time na hora. Você pode conectar de novo depois."
- Ferramentas: "O que a IA pode fazer" (frases da seção 3, sem nomes técnicos na frente).

---

## 8. Fora de escopo

- Nenhuma mudança em `lib/mcp/**`, rotas `/api/mcp`, `/.well-known/**`, `/llms.txt` ou `/llm`.
- Nenhuma mudança nas regras de escopo ou de revogação no backend. A confirmação é só de interface.
- A página pública `/llm` não é redesenhada nesta entrega.

---

## 9. Perguntas abertas para aprovação

1. **Confirmação antes de revogar.** Proposta: sim, com `AlertDialog`. Isso muda o comportamento atual, que revoga direto. Aprova?
2. **Ordem dos assistentes.** Proposta: Claude, ChatGPT, Gemini, Outro. A atual começa por Gemini (Antigravity). Quer manter Gemini primeiro?
3. **Ferramentas em linguagem simples.** Proposta: agrupar por área com frases e recolher os nomes técnicos. Aprova?
4. **Textos ⚠.** Aprova a explicação de isolamento por time e precisa confirmar os caminhos de menu de Claude e ChatGPT?
5. **Blocos de desenvolvedor.** Proposta: recolhidos no fim da página. Quer que apareçam abertos para quem tem o papel master?

---

## 10. Plano de validação (após aprovação)

Na ordem do gate `screen-design-gate`:

1. Implementação com `corretor-studio-design`, `corretor-studio-frontend`, `corretor-studio-ui` e `design-system-guard`, seguindo este briefing.
2. `impeccable harden`, `clarify`, `adapt`, `typeset`, `colorize`, `polish` no alvo `integrations/mcp`, uma etapa por vez.
3. `bun run design:check`.
4. Verificação renderizada em 375 px e 1440 px, nos estados vazio, carregando e erro, com console limpo, sem rolagem horizontal e com foco visível.
5. Registro em `DOC/Implementation/corretor-studio-mcp/02-frontend.md` com comando, resultado e o que não foi verificado.
6. Testes: `typecheck`, `lint`, `governance:check` e a suíte E2E `e2e/specs/product/integrations/mcp.spec.ts` (ajustar seletores se o texto mudar).
