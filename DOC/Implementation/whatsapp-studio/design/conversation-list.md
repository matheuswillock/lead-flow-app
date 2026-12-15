# Briefing de Design — Lista de conversas do WhatsApp Studio (`conversation-list`)

- **Status:** aprovado pelo usuário em 2026-12-15. As perguntas da seção 10 ficaram sem resposta explícita: a implementação usa as recomendações marcadas como padrão, e as perguntas 4 (apagar etiqueta em uso) e 5 (paleta de etiquetas) precisam de resposta antes do código. Nenhum JSX foi escrito.
- **Decisão do usuário (2026-12-15), resposta à pergunta 5:** etiquetas usam paleta fixa de cores aprovadas que passam 4.5:1 com o texto, a mesma do briefing `chat-thread`. As demais perguntas seguem as recomendações marcadas como padrão.
- **Superfície:** `app` (register `product`, modo `Operate`). Densidade operacional, tokens de `DESIGN.md`, laranja como acento primário.
- **Componentes alvo:** `app/[supabaseId]/whatsapp/features/components/WhatsAppConversationList.tsx`, `AssignConversationModal.tsx`, e o novo painel de etiquetas (sheet).
- **Base de componentes (ReUI, consultada em 2026-12-15):**
  - `filters` (ReUI, variant `basic`): já existe em `components/reui/filters`.
  - `c-select-18` (select com avatares de usuário; registry: `avatar`, `field`, `select`).
  - `badge` (ReUI) e o padrão `c-badge-24` (avatar + nome + X), usados no cabeçalho do chat e nas linhas de filtro.
  - `sheet`, `context-menu` e `dialog` já existem em `components/ui`.
- **Premissas deste briefing:** o pedido do time já descreve o resultado com precisão. Assumi a leitura abaixo e marquei as dúvidas na seção 10.

## 1. Objetivo e usuário

- **Usuário:** Managers e Operators (SDR/Closer) que triam o número do time entre ligações.
- **Objetivo:** achar e priorizar a próxima conversa em segundos, filtrando por etiqueta, status da pipeline e dono, e atribuir ou trocar o dono sem abrir a conversa inteira.
- **Critério de sucesso:** filtrar "minhas conversas do estágio X com etiqueta Y" leva no máximo dois toques; a lista mostra dono e status em cada linha sem precisar de clique.

## 2. Estrutura da tela (de cima para baixo)

1. **Busca:** `FloatInput` atual ("Buscar nome, telefone ou lead").
2. **Filtros (ReUI `Filters`, variant `basic`):** chips removíveis, um por critério:
   - Etiquetas
   - Status da pipeline
   - Responsável
   - SDR
   - Closer
3. **Ação fixa:** "Nova conversa" (já existe).
4. **Lista:** linhas de conversa, rolagem própria (`ScrollArea`).

Os chips de filtro ficam abaixo da busca, na mesma coluna de 340 px no desktop. No mobile, a coluna ocupa a largura toda e os chips quebram em linhas.

## 3. Filtros

- **Etiquetas:** multi-seleção, cada opção mostra a cor da etiqueta. Lógica "qualquer uma" entre etiquetas.
- **Status da pipeline:** multi-seleção com as cores de `--stage-*`. Os 14 estágios de `DESIGN.md` §12.
- **Responsável, SDR e Closer:** seleção simples ou múltipla, com avatar em cada opção (`c-select-18`) e uma opção fixa "Sem atribuição" (exclusiva, usando `exclusive` do ReUI Filters).
- **Opção fixa "+ Nova etiqueta":** última linha do menu de Etiquetas. Abre um `Sheet` à esquerda, sobre a lista, para criar, renomear, trocar a cor e apagar etiquetas.
- **Chip sem valor:** chip "Selecione a condição" enquanto o critério não tem valor. Não filtra nada até ficar completo (comportamento do ReUI Filters, `flattenFilterConditions` descarta a regra incompleta).
- **Limpar tudo:** ação no final da barra, aparece só quando há filtro ativo.

## 4. Linhas da lista

- **Avatar:** circular, 40px (`Avatar size="lg"`), com contador de não lidas no canto superior direito (`avatar-message-count`, `semantic-danger`), conforme DESIGN.md §5.
- **Linha 1:** nome (ou telefone) em `font-semibold`, hora da última mensagem à direita em `tabular-nums`.
- **Linha 2:** prévia da última mensagem em `text-muted-foreground`, truncada em uma linha.
- **Linha 3:** badge de status do lead (`.lead-status-badge`, cor do estágio) ou "Sem lead", e o dono em texto com ícone (SDR ou Closer, primeiro nome). Sem dono: "Sem dono".
- **Selecionada:** fundo `bg-primary/5` e barra à esquerda em `--primary`, sem borda nova.
- **Hover e foco:** `hover:bg-muted/50`; foco visível com `--ring`.
- **Etiquetas na linha:** no máximo duas, com "+N" para o resto. Não entram no chip de badge de dono para não empilhar caixas.

## 5. Modal de atribuição (`AssignConversationModal`)

- **Layout:** `Dialog` com título "Atribuir conversa" e descrição curta do número do time.
- **Três selects (`c-select-18`):** Responsável, SDR e Closer. Cada um com avatares, opção "Sem atribuição" e busca quando a lista de usuários for longa.
- **Pré-seleção:** o select abre com o dono atual da função. A função é o slot da conversa (`responsibleUser`, `sdr`, `closer`), não a lista inteira.
- **Ações:** Cancelar e Salvar. Salvar fica desabilitado sem mudança. Ao salvar, o cabeçalho do chat e a linha da lista atualizam.
- **Permissão:** Operator só altera o próprio slot quando for permitido pelo backend; o select do outro slot fica desabilitado com dica do motivo.

## 6. Painel de etiquetas (`Sheet` à esquerda)

- **Abre:** a partir da opção "+ Nova etiqueta" no filtro de Etiquetas, sobre a lista, sem sair da lista.
- **Conteúdo:** lista de etiquetas existentes, cada linha com nome editável, seletor de cor (paleta curta aprovada) e botão apagar. Campo no topo para criar uma etiqueta nova com cor padrão.
- **Apagar:** confirmação antes (diálogo), com aviso de quantas conversas perdem a etiqueta.
- **Sem salvar em lote:** cada ação persiste na hora, com feedback curto na linha (ver estados).
- **Cor de etiqueta:** a paleta precisa passar 4.5:1 com o texto derivado (ver `chat-thread` seção 8 e pergunta 7 daquele briefing). Mesma decisão para os dois briefings.

## 7. Estados

- **Carregando:** quatro skeletons de linha (já existe).
- **Lista vazia sem busca ou filtro:** "Nenhuma conversa ainda" (já existe).
- **Lista vazia com filtro ou busca:** "Nenhuma conversa encontrada" com ação "Limpar filtros".
- **Erro ao carregar:** faixa de erro acima da lista com "Tentar de novo".
- **Filtro incompleto:** chip "Selecione a condição", sem efeito na lista.
- **Painel de etiquetas:** carregando, vazio ("Nenhuma etiqueta ainda. Crie a primeira acima.") e erro ao salvar (mensagem inline na linha).
- **Modal de atribuição:** carregando usuários (skeleton nos selects), erro ao salvar (mensagem no rodapé, modal permanece aberto).
- **Verificação obrigatória:** os estados acima em 375 px e 1440 px, sem rolagem horizontal, com foco visível nos chips, selects e linhas.

## 8. Ações

- Buscar, filtrar, limpar filtros.
- Selecionar conversa.
- Nova conversa.
- Criar, renomear, trocar cor e apagar etiqueta (sheet).
- Atribuir Responsável, SDR e Closer (modal).

## 9. Restrições

- **DESIGN.md:** avatar circular sem borda; `--stage-*` só para estágios da pipeline, nunca para etiqueta de usuário; sem card dentro de card; sem `window.confirm`.
- **Acessibilidade:** contraste 4.5:1 nas linhas e nos chips; alvo de toque 44 px; foco visível; chips removíveis com botão nomeado ("Remover filtro Etiquetas").
- **Filtros existentes:** o ReUI `Filters` já está em `components/reui/filters`. Reaproveitar, sem novo estado de filtro.
- **Dados:** filtros refletem a visibilidade estrita do Operator (mesma regra da busca de leads no briefing da inbox).
- **Idioma:** PT-BR na interface; identificadores em inglês.
- **Escopo fora:** a thread e o prompt são o briefing `chat-thread`.

## 10. Perguntas abertas (precisam de decisão do usuário)

1. **Etiquetas em lista e em filtro:** a lista mostra até duas etiquetas com "+N" (recomendo). Confirme.
2. **Status da pipeline no filtro:** 14 opções são muitas para chips. Mostrar só os estágios com conversas abertas, ou todos? Recomendo todos, com busca dentro do select.
3. **"Sem atribuição" como opção exclusiva:** confirma que é exclusiva, isto é, limpa os outros usuários no mesmo filtro?
4. **Painel de etiquetas:** apagar uma etiqueta usada em conversas remove dela todas, ou pede confirmação com contagem? Recomendo confirmação com contagem.
5. **Paleta de cores de etiqueta:** quantas cores e quais? Lista curta e aprovada evita contraste ruim (ver `chat-thread` pergunta 7).
6. **Operator e o select de outro slot:** o select do outro slot aparece desabilitado com dica (recomendo) ou some?
7. **Mobile:** o painel de etiquetas é `Sheet` à esquerda também no mobile, ou vira tela cheia?
8. **Contador de não lidas com filtro ativo:** o contador é do total ou do filtrado? Recomendo do total, para não confundir quem está filtrando.

## 11. Verificação prevista (depois da implementação)

- Sequência do gate: `impeccable harden`, `clarify`, `adapt`, `typeset`, `colorize`, `polish`, uma por vez, com `--target conversation-list`.
- `bun run design:check` precisa passar.
- Renderização em 375 px e 1440 px nos estados vazio, carregando e erro, com filtro ativo e com sheet de etiquetas aberta. Console limpo e foco visível.
